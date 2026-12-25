import { clickWave } from './click';

export const SR = 48000;
export const BEAT = 0.75; // 80 bpm
export const BLOCK = 512;

/** Deterministic noise, so a failure reproduces. */
function noise(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 31 - 1;
  };
}

/** A strum: a decaying mix of guitar-range partials with a broadband pick scrape. */
function strum(out: Float32Array, at: number, gain: number, rnd: () => number) {
  const start = Math.round(at * SR);
  for (let i = 0; i < SR * 0.4 && start + i < out.length; i++) {
    const t = i / SR;
    const env = Math.exp(-t / 0.15);
    let v = 0;
    for (const f of [110, 147, 196, 247, 330]) v += Math.sin(2 * Math.PI * f * t);
    out[start + i] = (out[start + i] ?? 0) + gain * env * (v / 5 + (i < SR * 0.004 ? rnd() : 0));
  }
}

/** Mic input for `beats` clicks heard `latency` late at `clickGain`, over noise, with strums (`strumGain`) offset by `strums` ms. */
export function take({ beats, latency, clickGain, noiseGain, strums, strumGain = 0.3 }: { beats: number; latency: number; clickGain: number; noiseGain: number; strums?: (k: number) => number | null; strumGain?: number }) {
  const rnd = noise(7);
  const mic = new Float32Array(Math.ceil((beats * BEAT + 1) * SR));
  for (let i = 0; i < mic.length; i++) mic[i] = noiseGain * rnd();
  const wave = clickWave(SR);
  for (let k = 0; k < beats; k++) {
    const s = Math.round((k * BEAT + latency) * SR);
    for (let i = 0; i < wave.length; i++) mic[s + i] = (mic[s + i] ?? 0) + clickGain * (wave[i] ?? 0);
    const ms = strums?.(k);
    if (ms != null) strum(mic, k * BEAT + latency + ms / 1000, strumGain, rnd);
  }
  return mic;
}

export function feed(mic: Float32Array, push: (b: Float32Array, at: number) => void) {
  for (let s = 0; s + BLOCK <= mic.length; s += BLOCK) push(mic.slice(s, s + BLOCK), s / SR);
}
