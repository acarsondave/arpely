import { GUITAR_SHAPES, voicingFromFrets } from 'ear-engine';

/** Test fixture rate: the strum tones below are rendered at it. */
export const RATE = 44100;

/** A strummed open shape for tests: each string a decaying harmonic tone, struck a few ms after the last. */
export function strum(name: string, seconds = 1.2, rate = RATE): Float32Array {
  const shape = GUITAR_SHAPES[name];
  if (!shape) throw new Error(`No shape for ${name}`);
  const out = new Float32Array(Math.round(rate * seconds) + rate / 2);
  const start = rate / 2;
  voicingFromFrets(shape).forEach((midi, s) => {
    const hz = 440 * 2 ** ((midi - 69) / 12);
    const at = start + Math.round(s * 0.008 * rate);
    for (let i = at; i < out.length; i++) {
      const t = (i - at) / rate;
      const env = Math.exp(-t * 2.5) * Math.min(1, t * 400);
      let v = 0;
      for (let h = 1; h <= 5; h++) v += Math.sin(2 * Math.PI * hz * h * t) / h ** 1.6;
      out[i] = (out[i] ?? 0) + 0.06 * env * v;
    }
  });
  return out;
}
