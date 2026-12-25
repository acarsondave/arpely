import { clickWave, type ClickTone } from './click';

/** `take` with a click every beat (off the beat by 0.13 s, so between the strums) peaking at `level` of the take's own peak. */
export function withClicks(take: Float32Array, rate: number, bpm: number, level: number, tone: ClickTone): Float32Array {
  const out = take.slice();
  const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  for (let k = 0; ; k++) {
    const at = Math.round((0.13 + (k * 60) / bpm) * rate);
    if (at >= out.length) return out;
    const w = clickWave(rate, k % 4 === 0, tone);
    for (let i = 0; i < w.length && at + i < out.length; i++) out[at + i] = (out[at + i] ?? 0) + (w[i] ?? 0) * level * peak;
  }
}
