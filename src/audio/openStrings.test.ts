import { describe, expect, it } from 'vitest';
import { OPEN_STRINGS } from './openStrings';
import { heardIn, picked } from './pluck.fixture';

/** The strings setup lights for what is played, as Onboarding matches them. */
const lit = (midis: readonly number[]) => heardIn(picked(midis, 0.6)).map((n) => OPEN_STRINGS.findIndex((s) => s.midi === n.midi));

describe('open strings, heard through the note listener', () => {
  it('names each open string, once a pluck', () => {
    expect(lit(OPEN_STRINGS.map((s) => s.midi))).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('counts the same string again when it is plucked again', () => {
    expect(lit([40, 40, 55, 55])).toEqual([0, 0, 3, 3]);
  });

  it('lights nothing for a fretted note or the right note in another octave', () => {
    expect(lit([56, 67])).toEqual([-1, -1]);
  });

  it('knows a string a little out of tune, and nothing between two notes', () => {
    expect(lit([55.3, 58.7])).toEqual([3, 4]);
    expect(lit([56.5])).toEqual([]);
  });
});
