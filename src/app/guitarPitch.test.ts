import { expect, it } from 'vitest';
import { STANDARD, TUNINGS, tuningNamed } from '../audio/tunings';
import { drillTuning, pitchOf, playedUp, tuningSign } from './guitarPitch';

it('moves with a guitar tuned down as a whole, and keeps to standard for tunings whose strings moved apart', () => {
  expect(Object.fromEntries(TUNINGS.map((t) => [t.name, [pitchOf(2, t, 440).up, drillTuning(t).name, tuningSign(t)]]))).toEqual({
    Standard: [2, 'Standard', null],
    'Drop D': [2, 'Standard', 'Standard tuning'],
    'Half step down': [1, 'Half step down', 'Half step down'],
    'Open G': [2, 'Standard', 'Standard tuning'],
    DADGAD: [2, 'Standard', 'Standard tuning'],
  });
  expect(pitchOf(0, tuningNamed('Half step down'), 432)).toEqual({ up: -1, refHz: 432 });
  expect(drillTuning(STANDARD)).toBe(STANDARD);
});

it("plays the app's own guitar at the tuner's A4", () => {
  expect(playedUp({ up: 2, refHz: 440 })).toBe(2);
  expect(playedUp({ up: -1, refHz: 430 })).toBeCloseTo(-1.398, 3);
});
