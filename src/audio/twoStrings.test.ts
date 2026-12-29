import { expect, it } from 'vitest';
import { StruckChords } from './chordAnswer';
import { heardIn } from './heard.fixture';
import { plucked } from './pluckTone.fixture';

const answers = (frets: number[], seed: number) => {
  const struck = new StruckChords();
  return heardIn(plucked(frets, 1, {}, 1.2, seed)).flatMap((h) => struck.take(h) ?? []);
};

it('takes no answer from open G and B, heard as a G chord', () => {
  expect(heardIn(plucked([-1, -1, -1, 0, 0, -1], 1, {}, 1.2, 16)).some((h) => h.chord === 'G')).toBe(true);
  expect(answers([-1, -1, -1, 0, 0, -1], 16)).toEqual([]);
});

it('takes a chord with any two strings muted as it did before', () => {
  for (const [a, b] of [[0, 1], [0, 5], [4, 5]]) expect(answers([3, 2, 0, 0, 0, 3].map((f, s) => (s === a || s === b ? -1 : f)), 16)).toEqual(['G']);
});
