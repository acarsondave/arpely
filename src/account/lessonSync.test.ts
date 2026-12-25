import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import jolene from '../plan/fixtures/lessons/jolene.json';
import { songFrom } from '../plan/reading';
import { isChord } from '../store/chords';
import { openDb, type Db } from '../store/db';
import { committed, day, fake, full, put, server } from './fakeFirestore';
import { exportPractice, importPractice, parsePractice } from './practiceFile';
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
