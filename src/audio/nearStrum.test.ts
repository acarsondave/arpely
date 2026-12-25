import { expect, it } from 'vitest';
import { tipFor, tonesOnly } from './nearStrum';

it('counts one extra chord tone as tone only, never two or a fretted wrong note', () => {
  const extra = (string: number, midi: number) => ({ string, midi, kind: 'extra' as const, confidence: 1 });
  const d = [2, 6, 9];
  expect([{}, { altMidi: 46 }].map((fretted) => tonesOnly(d, [{ ...extra(1, 45), ...fretted }]))).toEqual([true, false]);
  expect(tonesOnly(d, [extra(1, 45), extra(0, 50)])).toBe(false);
  expect(tonesOnly(d, [extra(0, 40)])).toBe(false);
});

it('names every ringing string to mute, lowest first, but only the likeliest fretted one to check', () => {
  const near = (...suspects: [number, 'extra' | 'wrong-note'][]) => ({ chord: 'D', toneOnly: false, suspects: suspects.map(([string, kind]) => ({ string, midi: 40, kind, confidence: 1 })) });
  expect(tipFor(near([1, 'extra'], [0, 'extra']), 'almost')).toMatchObject({ fix: 'mute', strings: ['low E', 'A'], at: [0, 1] });
  expect(tipFor(near([1, 'extra'], [4, 'wrong-note']), 'almost')).toMatchObject({ fix: 'mute', strings: ['A'], at: [1] });
  expect(tipFor(near([4, 'wrong-note'], [3, 'wrong-note']), 'almost')).toMatchObject({ fix: 'check', strings: ['B'], at: [4] });
  expect([near(), near([-1, 'wrong-note'])].map((n) => tipFor(n, 'almost'))).toEqual([undefined, undefined]);
});
