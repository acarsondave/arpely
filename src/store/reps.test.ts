import { expect, it } from 'vitest';
import { packReps, repSentence, splitReps, unitWord } from './reps';

it('keeps a run rep by rep and splits it back', () => {
  expect(packReps(['clean', 'partial', 'clean'])).toBe('cpc');
  expect(splitReps('cpc')).toEqual({ clean: 2, partial: 1 });
  expect(splitReps(undefined)).toBeUndefined();
  expect(repSentence({ clean: 2, partial: 1 })).toBe('2 clean, 1 partial');
});

it('never calls a graded trainer count clean', () => {
  expect(unitWord('clean', 'cp')).toBe('reps');
  expect(unitWord('clean', undefined)).toBe('clean');
  expect(unitWord('clean', 'c')).toBe('rep');
});
