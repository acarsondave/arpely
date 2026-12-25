import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MIGRATIONS, openDb, StorageError, type Db } from './db';
import { STARTER_CHORDS } from '../plan/curriculum';
import { drillChordsOf, knownChordsOf, Library, scoreHistory, UNDO_MS } from './library';
import type { Task } from './model';

let dbs: Db[] = [];
const opener = (name = 'lib') => {
  let db: Promise<Db> | null = null;
  return () => {
    db ??= openDb(name).then((d) => {
      dbs.push(d);
      return d;
    });
    return db;
  };
};
const task = (id: string): Task => ({ id, title: id, drill: 'none', seconds: 60, note: '' });

beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()));
afterEach(() => {
  dbs.forEach((d) => d.close());
  dbs = [];
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('schema upgrade', () => {
  it('keeps version 1 preferences and adds the later stores', async () => {
    const v1 = await openDb('up', MIGRATIONS.slice(0, 1));
    await v1.put('prefs', 'inputDeviceId', 'usb');
    v1.close();
    const v2 = await openDb('up');
    dbs.push(v2);
    expect(await v2.get('prefs', 'inputDeviceId')).toBe('usb');
    expect(await v2.getAll('routines')).toEqual([]);
  });
});

describe('the library', () => {
  it('keeps a drill score on the mark, filled against the best before it', async () => {
    const lib = new Library(opener());
    await lib.load();
    await lib.createRoutine({ name: 'Module 6', chords: ['G', 'C'], tasks: [task('x')] });
    await lib.markDone(['x'], { at: new Date(2026, 11, 7, 20), score: { value: 30, unit: '/min' } });
    await lib.markDone(['x'], { at: new Date(2026, 11, 8, 20), score: { value: 24, unit: '/min' } });
    expect(lib.get().days.get('2026-12-08')?.marks.x?.score).toEqual({ text: '24/min', fill: 0.8, value: 24, unit: '/min' });
    expect(scoreHistory(lib.get(), 'x', '/min')).toEqual({ last: 24, best: 30 });
  });

  it('keeps how each rep rang and the matching it was counted on', async () => {
    const lib = new Library(opener());
    await lib.load();
    await lib.createRoutine({ name: 'Module 6', chords: ['G', 'C'], tasks: [task('x')] });
    await lib.markDone(['x'], { at: new Date(2026, 11, 7, 20), score: { value: 3, unit: '/min', reps: 'ccp', matching: 'strict', topClean: 4 } });
    expect(lib.get().days.get('2026-12-07')?.marks.x?.score).toMatchObject({ value: 3, reps: 'ccp', matching: 'strict', topClean: 4 });
  });

  it('keeps the day’s better take when a drill runs again', async () => {
    const lib = new Library(opener());
    await lib.load();
    await lib.createRoutine({ name: 'Module 6', chords: ['G', 'C'], tasks: [task('x')] });
    await lib.markDone(['x'], { at: new Date(2026, 11, 8, 20), score: { value: 33, unit: '/min' } });
    await lib.markDone(['x'], { at: new Date(2026, 11, 8, 21), score: { value: 20, unit: '/min' } });
    await lib.markDone(['x'], { at: new Date(2026, 11, 8, 22) });
    expect(scoreHistory(lib.get(), 'x', '/min')).toEqual({ last: 33, best: 33 });
  });

  it('flags a hand tick, but a tick never turns a played task into one', async () => {
    const lib = new Library(opener());
    await lib.load();
    await lib.createRoutine({ name: 'Module 6', chords: ['G', 'C'], tasks: [task('x'), task('y')] });
    const at = new Date(2026, 11, 8, 20);
    await lib.markDone(['x'], { at, hand: true });
    await lib.markDone(['y'], { at });
    await lib.markDone(['y'], { at, hand: true });
    const marks = lib.get().days.get('2026-12-08')?.marks;
    expect(marks?.x?.hand).toBe(true);
    expect(marks?.y?.hand).toBeUndefined();
    await lib.markDone(['x'], { at });
    expect(lib.get().days.get('2026-12-08')?.marks.x?.hand).toBeUndefined();
  });

  it('works out known chords from the store as the write sees it', async () => {
    const lib = new Library(opener());
    await lib.load();
    await lib.setKnownChords(['D']);
    await lib.setKnownChords((s) => [...(s.knownChords ?? []), 'A']);
    expect(lib.get().knownChords).toEqual(['D', 'A']);
  });

  it('reads routines, the active one and today’s ticks back after a reload', async () => {
    const open = opener();
    const lib = new Library(open);
    await lib.load();
    const a = await lib.createRoutine({ name: 'Module 6', chords: ['G', 'C', 'D'], tasks: [task('x'), task('y')] });
    await lib.markDone(['x'], { at: new Date(2026, 11, 8, 20) });
    const again = new Library(open);
    await again.load();
    const s = again.get();
    expect(s.active).toBe(a);
    expect(s.routines[0]).toMatchObject({ name: 'Module 6', chords: ['G', 'C', 'D'] });
    expect(Object.keys(s.days.get('2026-12-08')?.marks ?? {})).toEqual(['x']);
  });

  it('keeps the chords you know per user, apart from the routine’s own chords', async () => {
    const open = opener();
    // Routines are listed by when they were made: two in one millisecond could swap.
    let t = 0;
    const lib = new Library(open, () => ++t);
    await lib.load();
    expect(knownChordsOf(lib.get())).toEqual([]);
    await lib.createRoutine({ name: 'Module 6', chords: ['G', 'C', 'D'], known: ['G', 'C', 'Em'] });
    await lib.setKnownChords(['G', 'C', 'Em', 'Am']);
    await lib.createRoutine({ name: 'Other', chords: ['A'] });
    const again = new Library(open);
    await again.load();
    expect(knownChordsOf(again.get())).toEqual(['G', 'C', 'Em', 'Am']);
    expect(again.get().routines.map((r) => r.chords)).toEqual([['G', 'C', 'D'], ['A']]);
    // Drills draw from the user's list; the routine's chords and the starter set only fill in.
    expect(drillChordsOf(again.get(), { chords: ['G', 'C', 'D'] })).toEqual(['G', 'C', 'Em', 'Am']);
    expect(drillChordsOf({ knownChords: ['G'], onboarding: null }, { chords: ['G', 'D'] })).toEqual(['G', 'D']);
    expect(drillChordsOf({ knownChords: null, onboarding: null }, { chords: [] })).toEqual([...STARTER_CHORDS]);
  });

  it('refuses a change when the days could not be read, so today’s stored marks survive', async () => {
    const open = opener();
    const first = new Library(open);
    await first.load();
    await first.markDone(['x'], { at: new Date(2026, 11, 8, 20) });
    let calls = 0;
    const lib = new Library(() => (calls++ === 0 ? Promise.reject(new StorageError('blocked')) : open()));
    await lib.load();
    expect(lib.get().status).toBe('failed');
    await expect(lib.markDone(['y'], { at: new Date(2026, 11, 8, 21) })).rejects.toBeInstanceOf(StorageError);
    const again = new Library(open);
    await again.load();
    expect(Object.keys(again.get().days.get('2026-12-08')?.marks ?? {})).toEqual(['x']);
  });

  it('writes a task delete and its undo snapshot together, and undo puts it back in place', async () => {
    const open = opener();
    const lib = new Library(open);
    await lib.load();
    const r = await lib.createRoutine({ name: 'R', tasks: [task('a'), task('b'), task('c')] });
    await lib.deleteTask(r, 'b');
    // A fresh reader sees the snapshot that was written with the delete.
    const reader = new Library(open);
    await reader.load();
    expect(reader.get().undo).toMatchObject({ kind: 'task', index: 1, task: { id: 'b' } });
    await reader.undo();
    expect(reader.get().routines[0]?.tasks.map((t) => t.id)).toEqual(['a', 'b', 'c']);
    expect(reader.get().undo).toBeNull();
  });

  it('leaves memory unchanged when the write fails', async () => {
    const open = opener();
    const lib = new Library(open);
    await lib.load();
    const r = await lib.createRoutine({ name: 'R', tasks: [task('a')] });
    const db = await open();
    vi.spyOn(db, 'update').mockRejectedValueOnce(new StorageError('quota'));
    await expect(lib.deleteTask(r, 'a')).rejects.toBeInstanceOf(StorageError);
    expect(lib.get().routines[0]?.tasks).toHaveLength(1);
    expect(lib.get().undo).toBeNull();
  });

  it('keeps a technique clip and its footage count together, or neither', async () => {
    const open = opener();
    const lib = new Library(open);
    await lib.load();
    const clip = (id: string) => ({ id, check: 'c', at: 1, view: 1 as const, seconds: 25, video: new Blob(['v'], { type: 'video/webm' }) });
    await lib.keepClip(clip('a'));
    const db = await open();
    vi.spyOn(db, 'update').mockRejectedValueOnce(new StorageError('quota'));
    await expect(lib.keepClip(clip('b'))).rejects.toBeInstanceOf(StorageError);
    expect(lib.get().footageTakes).toBe(1);
    const again = new Library(opener());
    await again.load();
    expect(again.get().footageTakes).toBe(1);
    expect((await db.getAll('clips')).map((c) => c.id)).toEqual(['a']);
  });

  it('pins and deletes a clip, and the Footage count follows the clips kept', async () => {
    const lib = new Library(opener());
    await lib.load();
    const clip = (id: string) => ({ id, check: 'c', at: 1, view: 0 as const, seconds: 25, video: new Blob(['v'], { type: 'video/webm' }) });
    await lib.keepClip(clip('a'));
    await lib.keepClip(clip('b'));
    await lib.pinClip('a', true);
    await lib.removeClip('b');
    // Pinning a clip another tab already deleted leaves it deleted.
    await lib.pinClip('b', true);
    expect((await lib.clips()).map((c) => [c.id, c.kept])).toEqual([['a', true]]);
    expect(lib.get().footageTakes).toBe(1);
  });

  it('keeps the newest 10 sittings and every pinned clip, and Delete all clears even pinned ones', async () => {
    const lib = new Library(opener());
    await lib.load();
    const clip = (id: string, check: string, at: number) => ({ id, check, at, view: 0 as const, seconds: 25, video: new Blob(['v'], { type: 'video/webm' }) });
    // Two takes in the oldest sitting; one of them pinned.
    await lib.keepClip(clip('old-a', 's0', 0));
    await lib.keepClip(clip('old-b', 's0', 1));
    await lib.pinClip('old-a', true);
    for (let i = 1; i <= 10; i++) await lib.keepClip(clip(`c${i}`, `s${i}`, i * 10));
    const ids = (await lib.clips()).map((c) => c.id);
    expect(ids).toContain('old-a');
    expect(ids).not.toContain('old-b');
    expect(ids).toHaveLength(11);
    expect(lib.get().footageTakes).toBe(11);
    await lib.removeAllClips();
    expect(await lib.clips()).toEqual([]);
    expect(lib.get().footageTakes).toBe(0);
  });

  it('Free removes the oldest sittings in one write and says what went', async () => {
    const lib = new Library(opener());
    await lib.load();
    const big = { size: 6e8 } as Blob;
    for (let i = 0; i < 3; i++) await lib.keepClip({ id: `c${i}`, check: `s${i}`, at: i, view: 0, seconds: 25, video: big });
    expect(await lib.freeClips()).toEqual({ count: 1, bytes: 6e8 });
    expect((await lib.clips()).map((c) => c.id).sort()).toEqual(['c1', 'c2']);
    expect(lib.get().footageTakes).toBe(2);
  });

  it('counts Footage from the kept clips, not a stored number left over from older builds', async () => {
    const open = opener();
    const db = await open();
    await db.commit([{ store: 'meta', key: 'footageTakes', value: 3 }]);
    const lib = new Library(open);
    await lib.load();
    expect(lib.get().footageTakes).toBe(0);
    await lib.removeClip('missing');
    expect(lib.get().footageTakes).toBe(0);
  });

  it('keeps a deleted routine in history and restores it as a new routine without switching', async () => {
    let now = 1_000_000;
    const lib = new Library(opener(), () => now);
    await lib.load();
    const keep = await lib.createRoutine({ name: 'Keep', tasks: [task('k')] });
    const gone = await lib.createRoutine({ name: 'Gone', tasks: [task('g')] });
    await lib.setActive(keep);
    await lib.deleteRoutine(gone);
    const [version] = lib.get().history;
    expect(version).toMatchObject({ reason: 'delete', routine: { name: 'Gone' } });
    if (!version) return;
    now += UNDO_MS + 1;
    await lib.undo();
    expect(lib.get().routines.map((r) => r.name)).toEqual(['Keep']);
    const back = await lib.restoreVersion(version.id);
    expect(lib.get().routines.map((r) => r.name)).toEqual(['Keep', 'Gone']);
    expect(lib.get().active).toBe(keep);
    expect(back).not.toBe(gone);
  });

  it('keeps both tabs’ edits and ticks when two tabs write from what they read earlier', async () => {
    const a = new Library(opener());
    const b = new Library(opener());
    await a.load();
    const r = await a.createRoutine({ name: 'R', tasks: [task('a1')] });
    await b.load();
    await a.addTasks(r, [task('fromA')]);
    await a.markDone(['a1'], { at: new Date(2026, 11, 8, 20) });
    await b.addTasks(r, [task('fromB')]);
    await b.markDone(['fromB'], { at: new Date(2026, 11, 8, 21) });
    const fresh = new Library(opener());
    await fresh.load();
    expect(fresh.get().routines[0]?.tasks.map((t) => t.id)).toEqual(['a1', 'fromA', 'fromB']);
    expect(Object.keys(fresh.get().days.get('2026-12-08')?.marks ?? {})).toEqual(['a1', 'fromB']);
  });

  it('tells the other tabs to read again after a write', async () => {
    const name = `tabs-${Math.random()}`;
    const [ca, cb] = [new BroadcastChannel(name), new BroadcastChannel(name)];
    try {
      const a = new Library(opener(), Date.now, ca);
      const b = new Library(opener(), Date.now, cb);
      await a.load();
      await b.createRoutine({ name: 'From B' });
      await vi.waitFor(() => expect(a.get().routines.map((r) => r.name)).toEqual(['From B']));
    } finally {
      ca.close();
      cb.close();
    }
  });

  it('keeps a tick made while a reload was still reading', async () => {
    const open = opener();
    const lib = new Library(open);
    await lib.load();
    await lib.createRoutine({ name: 'R', tasks: [task('t1')] });
    const db = await open();
    const view = db.view.bind(db);
    let release: () => void = () => undefined;
    const held = new Promise<void>((r) => (release = r));
    // The reload reads before the tick commits, and lands after it.
    vi.spyOn(db, 'view').mockImplementationOnce(async (stores, read) => {
      const snapshot = await view(stores, read);
      await held;
      return snapshot;
    });
    const reload = lib.load();
    await lib.markDone(['t1'], { at: new Date(2026, 11, 8, 20) });
    release();
    await reload;
    expect(Object.keys(lib.get().days.get('2026-12-08')?.marks ?? {})).toEqual(['t1']);
  });

  it('refuses the 101st task', async () => {
    const lib = new Library(opener());
    await lib.load();
    const r = await lib.createRoutine({ name: 'Full', tasks: Array.from({ length: 100 }, (_, i) => task(`t${i}`)) });
    await expect(lib.addTasks(r, [task('one-more')])).rejects.toThrow('up to 100');
  });
});
