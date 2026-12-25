import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import rules from '../../firestore.rules?raw';
import jolene from '../plan/fixtures/lessons/jolene.json';
import { songFrom } from '../plan/reading';
import { isChord } from '../store/chords';
import { MIGRATIONS, openDb, type Db } from '../store/db';
import type { ImportRecord, LessonSong } from '../store/lessonSong';
import { committed, day, fake, full, put, server } from './fakeFirestore';
import { exportPractice, importPractice, parsePractice, STORES } from './practiceFile';
import { mergeRecord } from './mergeRecord';
import { startSync, type Sync } from './sync';

vi.mock('firebase/firestore', () => import('./fakeFirestore'));

/*
 * A song read from a lesson, met by a version of the app from before such songs. That version syncs with the same
 * rules as this one, which look at a song's id, title, sections and time and nothing else, and it opens a song only
 * when `readableBefore` says so.
 */

/** What decided whether a saved song could be opened, as it was before lesson songs. Never update it with the app. */
function readableBefore(x: unknown): boolean {
  const u = x as { id?: unknown; title?: unknown; bpm?: unknown; beatsPerBar?: unknown; strum?: unknown; sections?: unknown } | null;
  return (
    !!u && typeof u.id === 'string' && typeof u.title === 'string' && typeof u.bpm === 'number' &&
    (u.beatsPerBar === 3 || u.beatsPerBar === 4 || u.beatsPerBar === 6) &&
    typeof u.strum === 'string' && Array.isArray(u.sections) &&
    u.sections.every((s: { bars?: unknown } | null) => !!s && Array.isArray(s.bars) && s.bars.every((b: { chord?: unknown } | null) => !!b && isChord(b.chord)))
  );
}

const song = songFrom(jolene, 100);
const ID = `songs:${song.id}`;
let db: Db;
let running: Sync | undefined;

async function connect() {
  let synced = false;
  running = await startSync({ fs: {} as never, uid: 'u1', db: async () => db, onApplied: () => {}, onStatus: (st) => (synced ||= st === 'synced') });
  fake.emit?.(full());
  await vi.waitFor(() => expect(synced).toBe(true), { timeout: 2000 });
}

beforeEach(async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  db = await openDb('lessons');
  server.clear();
  committed.length = 0;
  fake.gate = null;
  fake.refuses = null;
});
afterEach(() => {
  running?.stop();
  db.close();
  vi.unstubAllGlobals();
});

it('is kept by an older app, which says it can’t be read', async () => {
  put(ID, song);
  await connect();
  const kept = await db.get('songs', song.id);
  expect(kept).toEqual(song);
  expect(readableBefore(kept)).toBe(false);
});

it('is never uploaded over by an older app, whatever else that app uploads', async () => {
  put(ID, song);
  const held = server.get(ID)?.value;
  await connect();
  await db.commit([{ store: 'days', key: '2026-12-01', value: day('2026-12-01', ['t1']) as never }]);
  running?.stop();
  await connect();
  expect(server.has('days:2026-12-01')).toBe(true);
  expect(committed.flat()).not.toContain(ID);
  expect(server.get(ID)?.value).toBe(held);
});

it('wins over the older chart an app still holds under its id', async () => {
  const older = { id: song.id, title: 'Jolene', artist: '', capo: 0, bpm: 110, beatsPerBar: 4 as const, strum: 'D-D-D-D-', sections: [], updatedAt: 50 };
  await db.commit([{ store: 'songs', key: song.id, value: older }]);
  put(ID, song);
  await connect();
  expect(await db.get('songs', song.id)).toEqual(song);
  expect(JSON.parse(server.get(ID)?.value ?? '{}')).toEqual(song);
});

it('goes up from this app and into an export file and back unchanged', async () => {
  await db.commit([{ store: 'songs', key: song.id, value: song }]);
  await connect();
  expect(JSON.parse(server.get(ID)?.value ?? '{}')).toEqual(song);

  const file = parsePractice(JSON.stringify(await exportPractice(db)));
  const other = await openDb('other');
  await importPractice(other, file);
  expect(await other.get('songs', song.id)).toEqual(song);
  other.close();
});

const draft: LessonSong = { ...song, draft: true };
const record: ImportRecord = { id: song.id, link: 'https://youtu.be/x', place: 1, updatedAt: 100 };
const merged = (store: 'songs' | 'lessons', a: unknown, b: unknown) => {
  const [here, there] = [mergeRecord(store, a, b, true), mergeRecord(store, b, a, true)];
  expect(JSON.stringify(here)).toBe(JSON.stringify(there)); // Both devices settle on one text, or they would upload over each other for ever.
  return here;
};

it('is the saved song once saved anywhere, whatever was answered in a chart after', () => {
  const later = { ...draft, capo: 5, updatedAt: 300 };
  expect(merged('songs', { ...song, updatedAt: 200 }, later)).toEqual({ ...song, updatedAt: 200 });
  expect(merged('songs', { ...draft, updatedAt: 200 }, later)).toEqual(later);
  expect(merged('songs', { ...song, updatedAt: 400 }, later)).toEqual({ ...song, updatedAt: 400 });
});

it('goes on being checked on another device, with the count where it was', async () => {
  const half = { ...draft, doubts: draft.doubts.slice(1), asked: 3, updatedAt: 200 };
  await db.commit([{ store: 'songs', key: song.id, value: half }]);
  await connect();
  running?.stop();
  db.close();
  db = await openDb('phone');
  await connect();
  expect(await db.get('songs', song.id)).toEqual(half);
});

it('stays removed when a computer reports progress afterwards, and stored when it was stored anywhere', () => {
  const computer = { id: 'c1', name: 'Studio' };
  const removed: ImportRecord = { ...record, ended: 'removed', updatedAt: 200 };
  const running: ImportRecord = { ...record, last: { state: 'running', computer, at: 900 } };
  expect(merged('lessons', removed, running)).toEqual({ ...removed, last: running.last });
  expect(merged('lessons', { ...record, updatedAt: 300 }, removed)).toEqual({ ...record, updatedAt: 300 }); // Put back.
  expect(merged('lessons', { ...record, ended: 'stored', updatedAt: 150 }, removed)).toEqual(removed);
  expect(merged('lessons', { ...record, ended: 'stored' }, { ...record, place: 4, updatedAt: 300 })).toEqual({ ...record, place: 4, ended: 'stored', updatedAt: 300 });
});

it('uploads practice apart from imports, so an account that refuses those still takes the rest', async () => {
  await db.commit([
    { store: 'songs', key: song.id, value: song },
    { store: 'lessons', key: song.id, value: record },
    { store: 'readings', key: song.id, value: jolene },
    { store: 'days', key: '2026-12-01', value: day('2026-12-01', ['t1']) as never },
  ]);
  await connect();
  const of = (ids: string[]) => ids.map((id) => id.replace(/^set (\w+):.*/, '$1')).sort();
  expect(committed.map(of)).toEqual([['days', 'songs'], ['lessons', 'readings']]);
});

it('is allowed by the account’s rules, every store of it', () => {
  const allowed = /store in \[([^\]]+)\]/.exec(rules)?.[1]?.match(/\w+/g);
  expect(allowed?.sort()).toEqual([...STORES].sort());
});

it('leaves imports out of an export with none, which older versions would refuse whole', async () => {
  expect(Object.keys((await exportPractice(db)).stores)).not.toContain('lessons');
  await db.commit([{ store: 'lessons', key: song.id, value: record }, { store: 'readings', key: song.id, value: jolene }]);
  const file = parsePractice(JSON.stringify(await exportPractice(db)));
  expect(file.stores).toMatchObject({ lessons: { [song.id]: record }, readings: { [song.id]: jolene } });
  expect(() => parsePractice(JSON.stringify({ ...file, stores: { lessons: { [song.id]: { id: song.id } } } }))).toThrow('damaged');
});

it('starts its stores without marks an older version left, which would read as deleted here', async () => {
  const old = await openDb('old', MIGRATIONS.slice(0, -1));
  await old.commit([{ store: 'syncBase', key: `u1/lessons:${song.id}`, value: '{}' }, { store: 'syncBase', key: 'u1/days:2026-12-01', value: '{}' }]);
  old.close();
  const now = await openDb('old');
  expect(Object.keys(await now.view(['syncBase'], (r) => r.entries('syncBase')))).toEqual(['u1/days:2026-12-01']);
  now.close();
});

const importOf = (id: string) => ({ store: 'lessons' as const, key: id, value: { ...record, id } });
const riff = (id: string) => ({ store: 'riffs' as const, key: id, value: { id, name: id, bpm: 80, slots: 8, bar: 8, notes: [], speed: 100, updatedAt: 1 } });

it('takes practice up now and later while the account refuses imports, and the imports once it doesn’t', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  fake.refuses = /^(lessons|readings):/;
  await db.commit([importOf('my-1'), { store: 'days', key: '2026-12-01', value: day('2026-12-01', ['t1']) as never }]);
  running = await startSync({ fs: {} as never, uid: 'u1', db: async () => db, onApplied: () => {}, onStatus: () => {} });
  fake.emit?.(full());
  await vi.waitFor(() => expect([...server.keys()]).toEqual(['days:2026-12-01']));
  await db.commit([{ store: 'days', key: '2026-12-02', value: day('2026-12-02', ['t1']) as never }]);
  await running.flush(); // Nothing the account will take is left, so this doesn't hold up a sign-out.
  expect([...server.keys()].sort()).toEqual(['days:2026-12-01', 'days:2026-12-02']);
  expect(await db.get('lessons', 'my-1')).toBeTruthy();
  fake.refuses = null;
  running.stop();
  await connect();
  expect(server.has('lessons:my-1')).toBe(true);
  vi.restoreAllMocks();
});

it.each([0, 1, 99, 100, 101, 200])('uploads every record, never the two kinds together, with %i of practice', async (n) => {
  await db.commit([...Array.from({ length: n }, (_, i) => riff(`r${i}`)), ...Array.from({ length: 101 }, (_, i) => importOf(`my-${i}`))]);
  await connect();
  expect(server.size).toBe(n + 101);
  expect(committed.every((ids) => ids.length <= 100 && new Set(ids.map((id) => id.startsWith('set lessons:'))).size === 1)).toBe(true);
});

it('settles when two devices changed it in the same millisecond, saved on one of them', async () => {
  const phone = await openDb('phone');
  const open = [db, phone];
  await db.commit([{ store: 'songs', key: song.id, value: { ...song, capo: 2, updatedAt: 500 } }]);
  await phone.commit([{ store: 'songs', key: song.id, value: { ...draft, capo: 1, updatedAt: 500 } }]);
  const round = async () => {
    for (const d of open) {
      db = d;
      await connect();
      running?.stop();
    }
  };
  await round();
  await round();
  committed.length = 0;
  await round();
  expect(committed).toEqual([]);
  const [a, b] = await Promise.all(open.map((d) => d.get('songs', song.id)));
  expect(a).toEqual(b);
  expect(a).not.toHaveProperty('draft');
  phone.close();
  db = open[0] ?? db;
});

it.each(MIGRATIONS.slice(1).map((_, i) => i + 1))('keeps what is here when upgraded from version %i', async (v) => {
  const old = await openDb(`v${v}`, MIGRATIONS.slice(0, v));
  await old.put('prefs', 'capo', 3);
  old.close();
  const now = await openDb(`v${v}`);
  expect(await now.get('prefs', 'capo')).toBe(3);
  expect(await now.getAll('lessons')).toEqual([]);
  now.close();
});
