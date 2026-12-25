import { expect, it } from 'vitest';
import { toSong } from '../plan/savedSongs';
import { songById, type Song } from '../plan/songs';
import type { SongTiming } from '../store/db';
import { addBar, addSection, draftOf, editable, finish, moveSection, removeBar, removeSection, setBeats, setBpm, type Draft } from './mine';
import { blankTiming, editedKey, tap, timedSong, timingFor } from './timings';

const found = songById('stand-by-me');
if (!found) throw new Error('no such song');
const original = found;
const VIDEO = original.youtubeId ?? '';
const edited = (f: (d: Draft) => Draft) => toSong(finish(f(draftOf(editable(original))), 1));
/** Every section tapped, ten seconds apart from `from`. */
const taps = (song: Song, from = 0): SongTiming => {
  let t = blankTiming(song, song.youtubeId ?? VIDEO);
  for (let i = 0; i <= song.sections.length; i++) t = tap(t, i, from + i * 10) ?? t;
  return t;
};
const saved = (...all: SongTiming[]) => new Map(all.map((t) => [t.songId, t]));

it('keeps the original’s timing through an edit that leaves its shape alone', () => {
  const old = taps(original);
  delete old.layout; // as saved before timings carried one
  const song = edited((d) => setBpm(d, 100));
  expect(timingFor(saved(old), song)).toBe(old);
});

it.each([
  ['a bar removed', (d: Draft) => removeBar(d, 1, 0)],
  ['sections of different lengths swapped', (d: Draft) => moveSection(d, 0, 1)],
  ['another time signature', (d: Draft) => setBeats(d, 3)],
])('doesn’t steer a chart with %s by the original’s timing', (_, f) => {
  const song = edited(f);
  expect(song.sections).toHaveLength(original.sections.length);
  expect(timingFor(saved(taps(original)), song)).toBeUndefined();
  expect(timedSong(song, { ...taps(original) })).toBe(song);
});

it('times an edited chart beside the original, whose taps are there to restore', () => {
  const song = edited((d) => addBar(addSection(removeSection(d, 0)), d.sections.length - 1, 'G'));
  const mine = taps(song, 5);
  expect(mine.songId).toBe(editedKey(original.id));
  const all = saved(taps(original), mine);
  expect(timingFor(all, song)?.at[0]).toBe(5);
  expect(timingFor(all, original)?.at[0]).toBe(0);
});

it('keeps taps for another recording apart too', () => {
  const song = edited((d) => ({ ...d, link: 'https://youtu.be/dQw4w9WgXcQ' }));
  expect(blankTiming(song, 'dQw4w9WgXcQ').songId).toBe(editedKey(original.id));
  expect(timingFor(saved(taps(original)), song)).toBeUndefined();
});

it('keeps taps made against a pasted link when the edit gives the song that link', () => {
  const plain = songById('three-little-birds');
  if (!plain || plain.youtubeId) throw new Error('needs a built-in song without a recording');
  const edit = (f: (d: Draft) => Draft) => toSong(finish(f(draftOf(editable(plain))), 1));
  const old = taps(plain);
  delete old.layout;
  const link = (id: string) => (d: Draft) => ({ ...d, link: `https://youtu.be/${id}` });
  expect(timingFor(saved(old), edit(link(VIDEO)))).toBe(old);
  expect(timingFor(saved(old), edit(link('dQw4w9WgXcQ')))).toBeUndefined();
  expect(timingFor(saved(old), edit((d) => addBar(link(VIDEO)(d), 0, 'G')))).toBeUndefined();
});

it('leaves a recording the edit took out taken out', () => {
  const song = edited((d) => ({ ...d, link: '' }));
  expect(timingFor(saved(taps(original)), song)).toBeUndefined();
});
