import { NoteListener, type HeardNote } from 'ear-engine';
import { CLICKS, clickWave } from './click';

const SR = 48000;

/**
 * A picked line as the mic hears it: one string at a time, `sec` apart after a moment of room noise, each
 * ringing until the next is picked. MIDI numbers may be fractional: an out-of-tune guitar.
 */
export function picked(midis: readonly number[], sec: number): Float32Array {
  const lead = 0.3;
  const out = new Float32Array(Math.round((lead + midis.length * sec + 0.4) * SR));
  let seed = 7;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 31 - 1;
  for (let i = 0; i < out.length; i++) out[i] = 0.0005 * rnd();
  midis.forEach((m, k) => {
    const from = Math.round((lead + k * sec) * SR);
    const len = Math.min(out.length - from, Math.round((k === midis.length - 1 ? sec + 0.3 : sec) * SR));
    const hz = 440 * 2 ** ((m - 69) / 12);
    for (let i = 0; i < len; i++) {
      const t = i / SR;
      // The pick's scrape, then the string: overtones fade sooner than the fundamental. A finger stops it over the last 10 ms.
      let v = t < 0.004 ? 0.3 * rnd() : 0;
      for (let h = 1; h <= 8 && h * hz < 8000; h++) v += (Math.sin(2 * Math.PI * h * hz * t) * Math.exp(-t * (1.5 + h))) / h;
      out[from + i] = (out[from + i] ?? 0) + 0.15 * v * Math.min(1, t / 0.002) * Math.min(1, (len - i) / (0.01 * SR));
    }
  });
  return out;
}

/** `audio` with the timing drills' click in the mic at `times` (seconds), from a speaker in a room that echoes for 0.4 s. */
export function withClicks(audio: Float32Array, times: readonly number[], gain = 0.3): Float32Array {
  const out = audio.slice();
  const click = clickWave(SR);
  let seed = 11;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const echoes = Array.from({ length: 800 }, () => rnd() * 0.4).map((sec) => ({ sec, by: (rnd() < 0.5 ? -0.15 : 0.15) * Math.exp((-6.9 * sec) / 0.4) }));
  for (const t of times) for (const { sec, by } of [{ sec: 0, by: 1 }, ...echoes]) {
    const from = Math.round((t + sec) * SR);
    for (let i = 0; i < click.length && from + i < out.length; i++) out[from + i] = (out[from + i] ?? 0) + gain * by * (click[i] ?? 0);
  }
  return out;
}

/** The notes the drills hear in it (`useHeardNotes`), fed in the mic's blocks. */
export function heardIn(audio: Float32Array): HeardNote[] {
  const listener = new NoteListener({ sampleRate: SR, clickHz: CLICKS.strum.partials });
  const notes: HeardNote[] = [];
  for (let i = 0; i < audio.length; i += 512) listener.push(audio.subarray(i, i + 512), (n) => notes.push({ ...n }));
  return notes;
}
