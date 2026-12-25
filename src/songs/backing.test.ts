import { expect, test } from 'vitest';
import type { Song } from '../plan/songs';
import type { UserRiff } from '../store/db';
import { backing } from './backing';
import { timeline } from './timeline';

const song: Song = {
  id: 'two-chords',
  title: 'Two chords',
  artist: '',
  bpm: 120,
  beatsPerBar: 4,
  strum: 'D-D-D-D-',
  slotted: true,
  chords: ['Em', 'G'],
  sections: [{ label: 'Verse', bars: [{ chord: 'Em' }, { chord: 'G' }] }],
};
const starts = (s: Song, saved?: UserRiff) => [...new Set(backing(s, timeline(s), saved).hits.map((h) => h.t))];

test('strums each chord in the song’s pattern, in song seconds', () => {
  expect(starts(song)).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]);
  const { hits, length } = backing(song, timeline(song));
  expect(length).toBe(4);
  // Open low E for Em, third fret for G.
  expect(hits.find((h) => h.t === 0)?.midi).toBe(40);
  expect(hits.find((h) => h.t === 2)?.midi).toBe(43);
});

test('a strum with no count is not given a rhythm: each chord is struck once', () => {
  expect(starts({ ...song, slotted: undefined, strum: 'DUD' })).toEqual([0, 2]);
});

test('a capo lifts everything played behind it', () => {
  expect(backing({ ...song, capo: 2 }, timeline(song)).hits[0]?.midi).toBe(42);
});

test('the song’s own tab plays with the chords, in time, on a guitar of its own', () => {
  const saved: UserRiff = { id: 'r', name: 'r', bpm: 240, slots: 8, bar: 8, speed: 100, notes: [{ s: 0, f: 3, t: 0 }, { s: 0, f: 5, t: 3 }] } as UserRiff;
  const { hits } = backing(song, timeline(song), saved);
  const lead = hits.filter((h) => h.part === 1);
  expect(lead.map((h) => [h.t, h.midi])).toEqual([[0, 67], [0.75, 69]]);
  // It ends with the bars it covers, and the chords go on.
  expect(lead[1]?.until).toBe(2);
  expect(hits.filter((h) => h.part !== 1 && h.t >= 2)).not.toHaveLength(0);
  expect(hits.every((h, i) => i === 0 || h.t >= (hits[i - 1]?.t ?? 0))).toBe(true);
});
