import { expect, it } from 'vitest';
import { StruckChords } from './chordAnswer';
import type { Heard } from './heard';

const answered = (heard: Heard[]) => {
  const s = new StruckChords();
  return heard.flatMap((h) => s.take(h) ?? []);
};

it('starts no strum from a thump, which lifts the lows and not the middle', () => {
  const g = { at: 1, chord: 'G', source: 'strike', grade: 'clean', rang: 6, rise: 8 } as Heard;
  const ring = { ...g, at: 1.3, source: 'sustain' } as Heard;
  expect(answered([{ ...g, midRise: 1.9 }, ring])).toEqual([]);
  expect(answered([{ ...g, midRise: 2 }, ring])).toEqual(['G']);
});
