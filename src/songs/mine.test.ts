import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as ed from './mine';
import { songsView } from './search';
import { toSong } from '../plan/savedSongs';
import { SONGS, type Song } from '../plan/songs';
import { gridStrum, slottedStrum, strumFor } from './strum';
import { timeline } from './timeline';

const filled = (): ed.Draft => {
  let d = { ...ed.newDraft(), title: ' Sunday warm-up ' };
  d = ed.addBar(ed.addBar(d, 0, 'G'), 0, 'C');
  d = ed.addBar(ed.addSection(d), 1, 'D');
  return d;
};

describe('song editor draft', () => {
  it('saves a chart the play screens can run, with blank names filled and empty sections dropped', () => {
    const u = ed.finish(ed.addSection(filled()), 1000);
    expect(u.id.startsWith('my-')).toBe(true);
    expect(u.title).toBe('Sunday warm-up');
    expect(u.sections.map((s) => s.label)).toEqual(['Section 1', 'Section 2']);
    const song = toSong(u);
    expect(song.chords).toEqual(['G', 'C', 'D']);
    expect(timeline(song).bars).toHaveLength(3);
    expect(songsView(`?song=${u.id}&edit`)).toEqual({ kind: 'mine', id: u.id, open: 'edit' });
  });

  it('refuses to save without a title, a bar, or with a link that is not YouTube', () => {
    expect(ed.problems(ed.newDraft())).toEqual({ title: 'Give the song a title', bars: 'Add at least one bar' });
    expect(ed.problems({ ...filled(), link: 'example.com/x' }).link).toBeDefined();
    expect(ed.finish({ ...filled(), link: 'https://youtu.be/dQw4w9WgXcQ' }, 1).youtubeId).toBe('dQw4w9WgXcQ');
    expect(() => ed.finish(ed.newDraft(), 1)).toThrow(/title/);
  });

  it('gives a bar its own strum and drops it again once it matches the song', () => {
    let d = filled();
    d = ed.tapStroke(d, 0, 1, 1); // D- D- D- D- → DD D- D- D-
    expect(d.sections[0]?.bars[1]?.strum).toBe('DDD-D-D-');
    expect(gridStrum(d.sections[0]?.bars[1]?.strum ?? '', 4, 2).strokes).toHaveLength(8);
    for (let i = 0; i < 3; i++) d = ed.tapStroke(d, 0, 1, 1); // D → U → slap → rest: back to the song's strum
    expect(d.sections[0]?.bars[1]).toEqual({ chord: 'C' });
  });

  it('keeps a bar’s own strum while the song’s is tapped through it, and drops it on save if they match', () => {
    let d = ed.tapStroke(filled(), 0, 1, 1); // the second bar becomes DDD-D-D-
    d = ed.tapSongStroke(d, 1); // and for one tap the song matches it
    expect(ed.finish(d, 1).sections[0]?.bars[1]).toEqual({ chord: 'C' });
    d = ed.tapSongStroke(d, 1);
    expect([d.strum, ed.finish(d, 1).sections[0]?.bars[1]?.strum]).toEqual(['DUD-D-D-', 'DDD-D-D-']);
  });

  it('resets every strum when the time signature changes, so no bar keeps a count that no longer fits', () => {
    const d = ed.setBeats(ed.tapStroke(filled(), 0, 0, 1), 6);
    expect(d.strum).toBe('D--D--');
    expect(d.sections.flatMap((s) => s.bars).every((b) => b.strum === undefined)).toBe(true);
  });

  it('moves, duplicates and removes without losing the last section', () => {
    let d = ed.moveBar(filled(), 0, 0, 1);
    expect(d.sections[0]?.bars.map((b) => b.chord)).toEqual(['C', 'G']);
    expect(ed.moveBar(d, 0, 0, -1)).toEqual(d);
    d = ed.duplicateSection(d, 1);
    expect(d.sections).toHaveLength(3);
    d = ed.removeSection(ed.removeSection(ed.removeSection(d, 0), 0), 0);
    expect(d.sections).toEqual([{ label: '', bars: [] }]);
    expect(ed.setBpm(ed.setCapo(d, 40), 999)).toMatchObject({ capo: ed.CAPO.max, bpm: ed.BPM.max });
  });
});

describe('editing a built-in song', () => {
  it.each(SONGS.map((s) => [s.title, s] as const))('opens %s as charted, bar for bar and strum for strum', (_, song) => {
    const again = toSong(ed.finish(ed.draftOf(ed.editable(song)), 1));
    expect(again.id).toBe(song.id);
    expect([...again.chords].sort()).toEqual([...song.chords].sort());
    expect([again.youtubeId, again.lessonYoutubeId]).toEqual([song.youtubeId, song.lessonYoutubeId]);
    const played = (s: Song) => timeline(s).bars.map((b) => [b.chord, b.tag, strumFor(s, b.strum)]);
    expect(played(again)).toEqual(played(song));
  });

  it('keeps a bar of six strokes at six, whatever is tapped', () => {
    const d = ['D', 'D', 'U', 'U', 'D', 'U'].join('');
    expect(slottedStrum(d, 4)).toEqual({ strokes: [...d], counts: null });
    const wild = SONGS.find((s) => s.id === 'wild-thing');
    if (!wild) throw new Error('no such song');
    const song = toSong(ed.finish(ed.draftOf(ed.editable(wild)), 1));
    expect(strumFor(song, d)).toEqual({ strokes: [...d], counts: null });
  });
});

describe('my songs store', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('indexedDB', new IDBFactory());
  });
  afterEach(() => vi.unstubAllGlobals());

  it('round-trips a song, and deleting it takes its timing too', async () => {
    const mine = { ...(await import('./mine')), ...(await import('./saveSong')) };
    const { appDb } = await import('../store/prefs');
    const u = mine.finish(filled(), 5);
    await mine.saveSong(u);
    const db = await appDb();
    await db.put('timings', u.id, { songId: u.id, videoId: 'dQw4w9WgXcQ', at: [1, 2], end: 3, beatsPerBar: 4 });
    expect(await db.get('songs', u.id)).toEqual(u);
    await mine.deleteSong(u.id);
    expect(await db.get('songs', u.id)).toBeUndefined();
    expect(await db.get('timings', u.id)).toBeUndefined();
  });

  it('ties old taps to the chart they were made on before its bars change', async () => {
    const mine = { ...(await import('./mine')), ...(await import('./saveSong')) };
    const { toSong } = await import('../plan/savedSongs');
    const { timingFor } = await import('./timings');
    const { appDb } = await import('../store/prefs');
    const u = mine.finish(filled(), 5);
    await mine.saveSong(u);
    const db = await appDb();
    const at = u.sections.map((_, i) => i * 10);
    await db.put('timings', u.id, { songId: u.id, videoId: 'dQw4w9WgXcQ', at, end: 99, beatsPerBar: 4 });
    const longer = mine.finish(mine.addBar(mine.draftOf(u), 0, 'G'), 6);
    await mine.saveSong(longer);
    const t = await db.get('timings', u.id);
    if (!t) throw new Error('the taps were lost');
    const byId = new Map([[u.id, t]]);
    expect(timingFor(byId, toSong(longer))).toBeUndefined();
    expect(timingFor(byId, toSong(u))).toEqual(t);
  });

  it('leaves old taps alone when they were made on a chart with other sections', async () => {
    const mine = { ...(await import('./mine')), ...(await import('./saveSong')) };
    const { appDb } = await import('../store/prefs');
    const u = mine.finish(filled(), 5);
    await mine.saveSong(u);
    const db = await appDb();
    const old = { songId: u.id, videoId: 'dQw4w9WgXcQ', at: [...u.sections.map((_, i) => i * 10), 90], end: 99, beatsPerBar: 4 };
    await db.put('timings', u.id, old);
    await mine.saveSong(mine.finish(mine.addBar(mine.draftOf(u), 0, 'G'), 6));
    expect(await db.get('timings', u.id)).toEqual(old);
  });
});
