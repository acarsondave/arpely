import { expect, it } from 'vitest';
import { changesSound, Hearing } from './hearing';

// A low rate keeps minutes of sound quick to make; a reading is still 0.16 s, as at 48 kHz.
const RATE = 8000;
const BLOCK = 128;
const HOLD = 3;
const db = (d: number) => 10 ** (d / 20);

/** Repeatable noise, -1 to 1. */
const noise = () => {
  let x = 1;
  return () => ((x = (x * 16807) % 2147483647) / 2147483647) * 2 - 1;
};
const make = (sec: number, at: (t: number) => number) => Float32Array.from({ length: sec * RATE }, (_, i) => at(i / RATE));
/** White noise at about `level` dBFS. */
const room = (sec: number, level: number) => {
  const n = noise();
  return make(sec, () => n() * db(level) * Math.sqrt(3));
};
/** A decaying low chord every `gap` seconds, peaking near -20 dBFS, over a quiet room. */
const strums = (sec: number, gap: number) => {
  const n = noise();
  return make(sec, (t) => [82.4, 123.5, 164.8].reduce((s, f) => s + Math.sin(2 * Math.PI * f * t), 0) * db(-25) * Math.exp(-(t % gap) / 0.7) + n() * db(-58));
};
/** Noise with everything above about 40 Hz taken off, scaled to `level` dBFS. */
const rumble = (sec: number, level: number) => {
  const n = noise();
  let a = 0;
  let b = 0;
  const k = 1 - Math.exp((-2 * Math.PI * 40) / RATE);
  const raw = make(sec, () => (b += k * ((a += k * (n() - a)) - b)));
  const rms = Math.sqrt(raw.reduce((s, v) => s + v * v, 0) / raw.length);
  return raw.map((v) => (v * db(level)) / rms);
};

/** When it heard something, in seconds. */
const heardIn = (...parts: Float32Array[]) => {
  const h = new Hearing();
  const at: number[] = [];
  let from = 0;
  for (const p of parts) {
    for (let i = 0; i + BLOCK <= p.length; i += BLOCK) if (h.push(p.subarray(i, i + BLOCK), RATE)) at.push((from + i) / RATE);
    from += p.length;
  }
  return at;
};
/** Longest stretch without hearing, from the first time to the end. */
const longestGap = (at: number[], end: number) => Math.max(...[...at.slice(1), end].map((t, i) => t - (at[i] as number)));

it('never hears silence, steady noise or a low rumble', () => {
  expect(heardIn(make(10, () => 0))).toEqual([]);
  expect(heardIn(room(20, -40))).toEqual([]);
  expect(heardIn(rumble(30, -42))).toEqual([]);
});

it('does not take the room for a guitar after a muted start', () => {
  expect(heardIn(make(2, () => 0), room(10, -40))).toEqual([]);
});

it('takes a fan that starts up for the room within a few seconds', () => {
  expect(heardIn(room(3, -58), room(20, -35)).at(-1)).toBeLessThan(5.5);
});

it('hears a strum over the room, and then nothing more', () => {
  const at = heardIn(room(2, -50), strums(1, 1), room(6, -50));
  expect(at[0]).toBeGreaterThan(1.9);
  expect(at[0]).toBeLessThan(2.4);
  expect(at.at(-1)).toBeLessThan(3.2);
});

it('keeps hearing a minute of steady strumming', () => {
  for (const gap of [0.5, 1, 2]) expect(longestGap(heardIn(room(1, -58), strums(60, gap)), 61)).toBeLessThan(HOLD);
});

it('knows when the browser still changes the sound', () => {
  expect(changesSound({ echoCancellation: false, noiseSuppression: false, autoGainControl: false })).toBe(false);
  expect(changesSound({ echoCancellation: false })).toBe(false);
  expect(changesSound(undefined)).toBe(false);
  expect(changesSound({ echoCancellation: false, noiseSuppression: true })).toBe(true);
  expect(changesSound({ echoCancellation: 'all' })).toBe(true);
});
