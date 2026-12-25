import { describe, expect, it } from 'vitest';
import type { Song } from '../plan/songs';
import { timeline } from '../songs/timeline';
import { songTab } from './chartTab';
import { perform } from './perform';

const song: Song = {
  id: 't',
  title: 'T',
  artist: 'A',
  bpm: 120,
  beatsPerBar: 4,
  strum: 'D-DU-UDU',
  slotted: true,
  chords: ['G', 'C'],
  sections: [{ label: 'Verse', bars: [{ chord: 'G', then: [{ chord: 'C', at: 2 }] }] }],
};
/** The frets written at slot `t`, low E to high e. */
const at = (s: Song, t: number) => {
  const here = songTab(s, timeline(s)).notes.filter((n) => n.t === t);
  return [5, 4, 3, 2, 1, 0].map((string) => here.find((n) => n.s === string)?.f ?? 'x').join('');
};

it('writes each chord of a split bar where it is first strummed', () => {
  expect([at(song, 0), at(song, 5)]).toEqual(['320003', 'x32010']);
});

it('writes a chord the strum rests through on the beat it comes in on', () => {
  const once = { ...song, strum: 'D-------' };
  expect([at(once, 0), at(once, 4)]).toEqual(['320003', 'x32010']);
});

it('leaves a chord that is only slapped without frets', () => {
  const slap = { ...song, strum: 'D---X---' };
  expect([at(slap, 0), at(slap, 4)]).toEqual(['320003', 'xxxxxx']);
});

describe('a chord that comes in between beats, as a lesson may have it', () => {
  const split = (then: { chord: string; at: number }[], strum: string): Song => ({ ...song, strum, sections: [{ label: 'Verse', bars: [{ chord: 'G', then }, { chord: 'D' }] }] });

  it('is strummed from its own stroke, not from the next beat', () => {
    const s = split([{ chord: 'C', at: 1.5 }], 'D-DDDDDD');
    expect([at(s, 2), at(s, 3), at(s, 4)]).toEqual(['xxxxxx', 'x32010', 'xxxxxx']);
  });

  it('gets a slot of its own when it falls between two', () => {
    const s = split([{ chord: 'C', at: 1.25 }], '');
    expect(songTab(s, timeline(s)).bar).toBe(16);
    expect([at(s, 0), at(s, 5), at(s, 16)]).toEqual(['320003', 'x32010', 'xx0232']);
  });

  it('never lands on the next bar', () => {
    const s = split([{ chord: 'C', at: 3.99 }], '');
    const { bar } = songTab(s, timeline(s));
    expect([at(s, bar - 1), at(s, bar)]).toEqual(['x32010', 'xx0232']);
  });
});

it('strikes the same chord twice when no strum is known and the bar has it twice', () => {
  const s: Song = { ...song, strum: '', sections: [{ label: 'Verse', bars: [{ chord: 'G', then: [{ chord: 'G', at: 2 }] }] }] };
  expect(songTab(s, timeline(s)).strokes.map((k) => k.t)).toEqual([4]);
});

it.each(['N.C.', 'Gmaj9/B'])('stops the strings where %s comes in', (name) => {
  const s: Song = { ...song, strum: 'D-------', sections: [{ label: 'Verse', bars: [{ chord: 'G', then: [{ chord: name, at: 2 }] }, { chord: 'G' }] }] };
  const { hits } = perform({ ...songTab(s, timeline(s)), slots: 16 });
  expect(new Set(hits.filter((h) => h.t === 0).map((h) => h.until))).toEqual(new Set([4]));
  expect(new Set(hits.map((h) => h.t))).toEqual(new Set([0, 8]));
});
