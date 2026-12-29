/* Two plucked strings can sound like a chord to the engine: open D and B together read as a G nobody played. When their overtones make every note of
   the chord (low E and G make an Em) nothing here can tell: an Em with two strings muted sounds the same. */
import { FFT } from 'ear-engine';
import type { Heard } from './chordHearer';

const SIZE = 16384;
const LOW_HZ = 70;
const HIGH_HZ = 1500;
/** Peaks weaker than this share of the strongest are noise. */
const FAINT = 0.02;
/** A chord note weaker than this share of the strongest peak wasn't played. */
const MISSING = 0.05;
/** With this many of its strings at their own pitch it is a chord, even when a muted string takes one of its notes away. */
const ENOUGH = 4;
const TOP_NOTE = 77;

interface Peak { hz: number; size: number }

let fft: FFT | undefined;

function peaksOf(sound: Float32Array, rate: number): Peak[] {
  const n = Math.min(sound.length, SIZE);
  const [re, im] = [new Float64Array(SIZE), new Float64Array(SIZE)];
  for (let i = 0; i < n; i++) re[i] = (sound[sound.length - n + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / n));
  (fft ??= new FFT(SIZE)).transform(re, im);
  const size = (k: number) => Math.hypot(re[k] ?? 0, im[k] ?? 0) + 1e-12;
  const peaks: Peak[] = [];
  for (let k = Math.ceil((LOW_HZ * SIZE) / rate); k < (HIGH_HZ * SIZE) / rate; k++) {
    if (size(k) <= size(k - 1) || size(k) < size(k + 1)) continue;
    const [a, b, c] = [Math.log(size(k - 1)), Math.log(size(k)), Math.log(size(k + 1))];
    peaks.push({ hz: ((k + (0.5 * (a - c)) / (a - 2 * b + c || -1)) * rate) / SIZE, size: size(k) });
  }
  const top = Math.max(...peaks.map((p) => p.size));
  // A strong peak has weak ones of its own beside it, made by the window's edges.
  const edge = (p: Peak) => peaks.some((q) => q.size > p.size * 25 && Math.abs(q.hz - p.hz) < (5 * rate) / n);
  return peaks.filter((p) => p.size >= FAINT * top && !edge(p)).map((p) => ({ hz: p.hz, size: p.size / top }));
}

/** Whether what was heard as a chord is two strings and their overtones: one of its notes is missing, and few of its strings sound. */
export function onlyTwoStrings({ chord, detail }: Pick<Heard, 'chord' | 'detail'>): boolean {
  const played = detail?.verdicts.find(([name]) => name === chord)?.[1].strings;
  const { seg, fs, tuneCents } = detail?.ev ?? {};
  if (!seg || !fs || !played) return false;
  const sounding = new Set<number>();
  for (const { hz, size } of peaksOf(seg, fs)) {
    const note = 69 + 12 * Math.log2(hz / 440) - (tuneCents ?? 0) / 100;
    if (size >= MISSING && note < TOP_NOTE + 0.5 && Math.abs(note - Math.round(note)) <= 0.4) sounding.add(Math.round(note));
  }
  const pitches = new Set([...sounding].map((note) => note % 12));
  return played.some((s) => !pitches.has(s.midi % 12)) && played.filter((s) => sounding.has(s.midi)).length < ENOUGH;
}
