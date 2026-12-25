import { describe, expect, it } from 'vitest';
import type { UserSong } from '../store/db';
import { KNOWN_CHORDS, SHAPES } from '../store/chords';
import { hasChord } from '../ui/Chord';
import { nextChord, partAt, recounted, sayBar, settled, withChord, type Chorded } from './barChords';
import { readable, toSong } from './savedSongs';

const split: Chorded = { chord: 'G', then: [{ chord: 'D', at: 2 }] };

describe('a bar of more than one chord', () => {
  it('says which chord sounds on each beat, and what comes next', () => {
    expect([0, 1, 2, 3].map((b) => partAt(split, b))).toEqual([0, 0, 1, 1]);
    expect(sayBar(split)).toBe('G then D');
    const bars: Chorded[] = [split, { chord: 'D' }, { chord: 'D', then: [{ chord: 'Bm', at: 3 }] }];
    expect([nextChord(bars, 0, 0), nextChord(bars, 0, 1), nextChord(bars, 2, 1)]).toEqual(['D', 'Bm', 'Bm']);
  });

  it('changes from the beat picked to the next change, and folds a repeat away on save', () => {
    const b = withChord(split, 1, 'Em');
    expect(b).toEqual({ chord: 'G', then: [{ chord: 'Em', at: 1 }, { chord: 'D', at: 2 }] });
    expect(settled(withChord(b, 1, 'G'))).toEqual(split);
    expect(settled(withChord(split, 2, 'G'))).toEqual({ chord: 'G' });
  });

  it('keeps a change in its place when the bar is counted another way', () => {
    const chords = (b: Chorded) => settled(b);
    expect(chords(recounted(split, 4, 6))).toEqual({ chord: 'G', then: [{ chord: 'D', at: 3 }] });
    const busy: Chorded = { chord: 'G', then: [{ chord: 'C', at: 2 }, { chord: 'D', at: 3 }] };
    const inThree = recounted(busy, 4, 3);
    expect(chords(inThree)).toEqual({ chord: 'G', then: [{ chord: 'D', at: 2 }] });
    // Trying 3/4 on the way loses nothing: it counts from the chords as they were picked.
    expect(recounted(inThree, 3, 4)).toEqual(busy);
    expect(chords(recounted(recounted(split, 4, 3), 3, 6))).toEqual({ chord: 'G', then: [{ chord: 'D', at: 3 }] });
    // A chord picked since is what counts from then on.
    expect(recounted(withChord(inThree, 1, 'Em'), 3, 6).then).toEqual([{ chord: 'Em', at: 2 }, { chord: 'D', at: 4 }]);
  });
});

describe('saved songs', () => {
  const song = (...bars: unknown[]) => ({ id: 'my-1', title: 'T', artist: '', beatsPerBar: 4, bpm: 90, capo: 0, strum: 'D-D-D-D-', sections: [{ label: 'V', bars }], updatedAt: 1 }) as unknown as UserSong;

  it('opens split bars and wider chords, and an old song unchanged', () => {
    const old = song({ chord: 'G' }, { chord: 'C', strum: 'D-DU-UDU' });
    expect(readable(old)).toBe(true);
    expect(toSong(old).sections).toEqual(old.sections);
    const now = song({ chord: 'G6', then: [{ chord: 'B7', at: 2 }] });
    expect(readable(now)).toBe(true);
    expect(toSong(now).chords).toEqual(['G6', 'B7']);
  });

  it.each([
    ['a chord nobody has drawn', { chord: 'H9' }],
    ['a name every object has', { chord: 'toString' }],
    ['a change past the bar', { chord: 'G', then: [{ chord: 'C', at: 4 }] }],
    ['changes out of order', { chord: 'G', then: [{ chord: 'C', at: 2 }, { chord: 'D', at: 1 }] }],
    ['a change that is not one', { chord: 'G', then: [null] }],
    ['no bar where one should be', null],
  ])('leaves out a song with %s', (_, bar) => expect(readable(song(bar))).toBe(false));
});

it('draws every chord with one finger mark a string, and keeps the ones the detector can’t hear out of drills', () => {
  for (const [name, [frets, fingers] = ['', '']] of Object.entries(SHAPES)) {
    expect([name, frets.length, fingers.length]).toEqual([name, 6, 6]);
    [...frets].forEach((f, i) => expect([name, i, fingers[i] === '-']).toEqual([name, i, f === 'x' || f === '0']));
  }
  expect(KNOWN_CHORDS.every(hasChord)).toBe(true);
  expect(['Bm', 'G6', 'Cmaj7'].some(hasChord)).toBe(false);
});
