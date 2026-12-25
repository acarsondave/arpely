import { expect, it, vi } from 'vitest';
import jolene from '../../plan/fixtures/lessons/jolene.json';
import { songFrom } from '../../plan/reading';
import type { SavedSong } from '../../store/db';
import { NewerEdit } from '../saveSong';
import { Checking } from './checking';
import { setCapo, setSpeed, settle } from './edits';

const song = songFrom(jolene, 100);
const settled = () => new Promise((r) => setTimeout(r, 0));

/** A store that refuses to replace a copy the writer hasn't seen, as the real one does. */
function store() {
  let held: SavedSong = song;
  const write = vi.fn(async (next: SavedSong, from?: SavedSong) => {
    await settled();
    if (from?.updatedAt !== held.updatedAt) throw new NewerEdit('newer', held);
    held = next;
  });
  return { write, held: () => held, put: (s: SavedSong) => void (held = s) };
}

it('keeps every answer as it is given, however fast they come', async () => {
  const s = store();
  const c = new Checking(song, s.write);
  c.change((l) => setCapo(l, 1));
  c.change((l) => setSpeed(l, 100));
  c.change((l) => settle(l, 'd2'));
  await vi.waitFor(() => expect(s.held()).toBe(c.state.song));
  expect(s.held()).toMatchObject({ capo: 1, bpm: 100 });
  expect(c.state).toMatchObject({ unsaved: false, newer: null });
});

it('undoes one visit at a time, and saves that too', async () => {
  const s = store();
  const c = new Checking(song, s.write);
  c.change((l) => setCapo(l, 1), 'a');
  c.change((l) => setCapo(l, 2), 'a');
  c.change((l) => setSpeed(l, 100), 'b');
  c.undo();
  expect(c.state.song).toMatchObject({ capo: 2, bpm: song.bpm });
  c.undo();
  expect(c.state.song).toMatchObject({ capo: song.capo, doubts: song.doubts });
  await vi.waitFor(() => expect(s.held()).toBe(c.state.song));
});

it('counts from the questions there were at first, and forgets the count with the last one', () => {
  const c = new Checking(song, store().write);
  c.change((l) => settle(l, 'd1'));
  expect(c.state.song.asked).toBe(3);
  const later = new Checking(c.state.song, store().write);
  later.change((l) => settle(l, 'd2'));
  expect(later.state.song.asked).toBe(3);
  later.change((l) => settle(l, 'd3'));
  expect(later.state.song).not.toHaveProperty('asked');
});

it('says when an answer couldn’t be kept, and keeps it on the next try', async () => {
  const s = store();
  s.write.mockRejectedValueOnce(new Error('disk full'));
  const c = new Checking(song, s.write);
  c.change((l) => setCapo(l, 1));
  await vi.waitFor(() => expect(c.state.unsaved).toBe(true));
  await c.save();
  expect(c.state.unsaved).toBe(false);
  expect(s.held()).toMatchObject({ capo: 1 });
});

it('shows a newer edit from elsewhere at once when nothing was answered here', () => {
  const c = new Checking(song, store().write);
  const theirs = { ...setCapo(song, 5), updatedAt: 200 };
  c.arrived(theirs);
  expect(c.state).toMatchObject({ song: theirs, newer: null });
});

it.each(['mine', 'theirs'])('never writes over a newer edit under answers given here, and keeps %s once asked', async (keep) => {
  const s = store();
  const c = new Checking(song, s.write);
  c.change((l) => setCapo(l, 1));
  await vi.waitFor(() => expect(s.held()).toBe(c.state.song));
  const theirs = { ...setCapo(song, 5), updatedAt: Date.now() + 60_000 };
  s.put(theirs);
  c.change((l) => setSpeed(l, 100));
  await settled();
  c.arrived(theirs);
  expect(c.state.newer).toBe(theirs);
  c.change((l) => setCapo(l, 9));
  await settled();
  expect(s.held()).toBe(theirs);
  if (keep === 'mine') c.keepMine();
  else c.takeNewer();
  await vi.waitFor(() => expect(s.held()).toBe(c.state.song));
  expect(s.held()).toMatchObject(keep === 'mine' ? { capo: 1, bpm: 100, updatedAt: theirs.updatedAt + 1 } : { capo: 5, bpm: song.bpm });
});

it('doesn’t take its own answer, coming back from the saved list, for someone else’s', async () => {
  const s = store();
  const c = new Checking(song, s.write);
  c.change((l) => setCapo(l, 1));
  c.arrived(c.state.song); // Shown while the write is still under way.
  c.change((l) => setCapo(l, 2));
  await vi.waitFor(() => expect(s.held()).toBe(c.state.song));
  c.arrived(structuredClone(c.state.song));
  expect(c.state.newer).toBeNull();
});

it('waits for the last answer before it says all is kept, and still tells when it can’t be', async () => {
  const s = store();
  const c = new Checking(song, s.write);
  c.change((l) => setCapo(l, 1));
  expect(c.kept()).toBe(false);
  await c.save();
  expect([c.kept(), s.held()]).toEqual([true, c.state.song]);
  s.write.mockRejectedValue(new Error('disk full'));
  c.change((l) => setCapo(l, 2));
  await c.save();
  expect([c.kept(), c.state.unsaved]).toEqual([false, true]);
});

it('never makes a change that would leave a song nothing can open', () => {
  const c = new Checking(song, store().write);
  c.change((l) => setCapo(l, 2.5));
  c.change((l) => setSpeed(l, 5000));
  expect(c.state).toMatchObject({ song, past: [] });
});

it('asks about the copy that is there even when its date is older, and saves again once asked', async () => {
  const s = store();
  const c = new Checking(song, s.write);
  const theirs = { ...setCapo(song, 5), updatedAt: 50 };
  s.put(theirs);
  c.change((l) => setCapo(l, 1));
  await vi.waitFor(() => expect(c.state.newer).toBe(theirs));
  await c.save(); // Nothing to do while the question is open, and nothing left hanging after it.
  c.keepMine();
  await c.save();
  expect(s.held()).toMatchObject({ capo: 1 });
});

it('drops the warning about an answer that a copy from elsewhere has replaced', async () => {
  const s = store();
  s.write.mockRejectedValueOnce(new Error('disk full'));
  const c = new Checking(song, s.write);
  c.change((l) => setCapo(l, 1));
  await vi.waitFor(() => expect(c.state.unsaved).toBe(true));
  c.arrived({ ...setCapo(song, 5), updatedAt: Date.now() + 60_000 });
  c.takeNewer();
  expect(c.state).toMatchObject({ unsaved: false, newer: null, adopted: 1, song: { capo: 5 } });
});

it('becomes the saved song when it is saved on another device, answers given here included', async () => {
  const s = store();
  const chart = { ...song, draft: true as const };
  s.put(chart);
  const c = new Checking(chart, s.write);
  c.arrived({ ...song, updatedAt: 200 });
  expect(c.state.song).not.toHaveProperty('draft');

  const s2 = store();
  s2.put(chart);
  const busy = new Checking(chart, s2.write);
  busy.change((l) => setCapo(l, 1));
  await busy.save();
  const theirs = { ...song, updatedAt: Date.now() + 60_000 };
  s2.put(theirs);
  busy.arrived(theirs);
  busy.keepMine();
  await busy.save();
  expect(s2.held()).toMatchObject({ capo: 1 });
  expect(s2.held()).not.toHaveProperty('draft');
  busy.undo();
  await busy.save();
  expect(s2.held()).not.toHaveProperty('draft');
});
