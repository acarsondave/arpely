import { voicingFromFrets } from 'ear-engine';
import { RATE } from './strumTone.fixture';

function lcg(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

/**
 * A plucked string at exactly `hz` (Karplus-Strong, resampled: its integer delays alone land up to ~15 cents off up the neck, too
 * coarse for detuned-string cases), low-passed and with a 3 ms attack ramp, as ear-engine's own m10 tests render it.
 */
function pluck(hz: number, sec: number, seed: number): Float32Array {
  const n = Math.round(RATE / hz);
  const r = lcg(seed);
  const line = Float32Array.from({ length: n }, () => r() * 2 - 1);
  const raw = new Float32Array(Math.round((sec + 0.1) * RATE));
  for (let i = 0, p = 0; i < raw.length; i++, p = (p + 1) % n) {
    const a = line[p] ?? 0;
    raw[i] = a;
    line[p] = 0.9985 * 0.5 * (a + (line[(p + 1) % n] ?? 0));
  }
  const ratio = hz / (RATE / (n - 0.5));
  const out = new Float32Array(Math.round(sec * RATE));
  let peak = 0;
  for (const v of raw) peak = Math.max(peak, Math.abs(v));
  for (let i = 0, lp = 0; i < out.length; i++) {
    const t = i * ratio;
    const k = Math.floor(t);
    const v = ((raw[k] ?? 0) * (1 - (t - k)) + (raw[k + 1] ?? 0) * (t - k)) * (0.5 / peak);
    lp += 0.35 * (v - lp);
    // 3 ms attack ramp, 80 ms release: a hard cut at the end reads as one more strum.
    out[i] = lp * Math.min(1, i / (0.003 * RATE), (out.length - i) / (0.08 * RATE));
  }
  return out;
}

/**
 * `grip` (frets low E to high e, -1 muted) plucked down `n` times, `gap` seconds apart, over a quiet noise floor. `cents[s]` detunes
 * string s, so a test can play a chord with one string out of tune.
 */
export function plucked(grip: readonly number[], n: number, cents: Record<number, number> = {}, gap = 1.3, seed = 11): Float32Array {
  const out = new Float32Array(Math.round(RATE * (0.4 + n * gap + 0.3)));
  const noise = lcg(5);
  for (let i = 0; i < out.length; i++) out[i] = (noise() * 2 - 1) * 0.002;
  for (let k = 0; k < n; k++) {
    let order = 0;
    grip.forEach((f, s) => {
      if (f < 0) return;
      const [midi = 0] = voicingFromFrets(grip.map((g, j) => (j === s ? g : -1)));
      const tone = pluck(440 * 2 ** ((midi - 69 + (cents[s] ?? 0) / 100) / 12), Math.min(gap, 1.3), seed + k * 31 + midi);
      const at = Math.round(RATE * (0.4 + k * gap + order++ * 0.012));
      for (let i = 0; i < tone.length && at + i < out.length; i++) out[at + i] = (out[at + i] ?? 0) + 0.5 * (tone[i] ?? 0);
    });
  }
  return out;
}
