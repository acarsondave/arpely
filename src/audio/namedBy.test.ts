import { expect, it } from 'vitest';
import { StruckChords } from './chordAnswer';
import type { Heard } from './heard';
import { ProvenChords } from './struck';

const setup = (heard: Heard[]) => {
  const p = new ProvenChords();
  return heard.flatMap((h) => p.take(h) ?? []);
};
/** A strum whose attack names nothing and whose ring names Dm `after` seconds later. */
const late = (at: number, after: number, grade = 'partial') =>
  [
    { at, chord: null, source: 'strike', rise: 20 },
    { at: at + after, chord: 'Dm', source: 'strike', grade, rise: 0.9, rang: 3 },
  ] as Heard[];

// Real phone strums of Dm: the open D string drowns the others, and the ring names the chord 0.5 to 0.6 s in.
it('lets a late ring name a strum in setup once a second strum backs it up', () => {
  expect(setup([...late(1, 0.62), ...late(3, 0.62)])).toEqual(['Dm']);
  expect(setup([...late(1, 0.62), ...late(3, 0.72)])).toEqual([]);
});

it('never proves or answers with a chord on one late ring', () => {
  expect(setup(late(1, 0.62, 'clean'))).toEqual([]);
  const quiz = new StruckChords();
  expect([...late(1, 0.62), ...late(3, 0.62)].map((h) => quiz.take(h))).toEqual([null, null, null, null]);
});
