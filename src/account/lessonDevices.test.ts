import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import jolene from '../plan/fixtures/lessons/jolene.json';
import { storeReading } from '../plan/imports';
import { songFrom } from '../plan/reading';
import { deleteSong } from '../songs/saveSong';
import { openDb, type Db } from '../store/db';
import type { ImportRecord, LessonSong } from '../store/lessonSong';
import { appDb } from '../store/prefs';
import { committed, fake, full, put, server } from './fakeFirestore';
import { startSync } from './sync';

vi.mock('firebase/firestore', () => import('./fakeFirestore'));

/*
 * One lesson on two devices that each did something with it before hearing from the other: `computer` stores what its
 * helper read (this app's own database), `phone` is where someone checked, saved or removed it first.
 */

const song = songFrom(jolene, 100);
const id = song.id;
const draft: LessonSong = { ...song, draft: true };
const record: ImportRecord = { id, link: 'https://youtu.be/x', place: 0, updatedAt: 100, ended: 'stored' };
let phone: Db;
let computer: Db;

async function sync(d: Db) {
  let synced = false;
  const running = await startSync({ fs: {} as never, uid: 'u1', db: async () => d, onApplied: () => {}, onStatus: (s) => (synced ||= s === 'synced') });
  fake.emit?.(full());
  await vi.waitFor(() => expect(synced).toBe(true), { timeout: 3000 });
  running.stop();
}
/** Both hear of everything, and then have nothing left to say. */
async function settle() {
  for (const d of [computer, phone, computer, phone]) await sync(d);
  committed.length = 0;
  for (const d of [computer, phone]) await sync(d);
  expect(committed).toEqual([]);
  const [here, there] = await Promise.all([computer.get('songs', id), phone.get('songs', id)]);
  expect(here).toEqual(there);
  return there;
}

beforeEach(async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  server.clear();
  committed.length = 0;
  fake.gate = null;
  fake.refuses = null;
  computer = await appDb();
  phone = await openDb('phone');
});
afterEach(() => {
  computer.close();
  phone.close();
  vi.unstubAllGlobals();
});

it.each([
  ['saved', { ...song, title: 'Mine', capo: 4, doubts: [], updatedAt: 300 }],
  ['half checked', { ...draft, capo: 4, doubts: draft.doubts.slice(1), updatedAt: 300 }],
])('keeps what was %s when a computer stores the lesson again, late', async (_, there) => {
  await phone.commit([{ store: 'songs', key: id, value: there }, { store: 'lessons', key: id, value: record }]);
  await sync(phone);
  expect(await storeReading(jolene)).toBe(true);
  expect(await settle()).toEqual(there);
});

it('keeps the saved song when a chart of it gets an answer elsewhere afterwards', async () => {
  for (const d of [computer, phone]) await d.put('songs', id, draft);
  await settle();
  const saved = { ...song, title: 'Mine', doubts: [], updatedAt: 200 };
  await phone.put('songs', id, saved);
  await computer.put('songs', id, { ...draft, capo: 1, updatedAt: 300 });
  expect(await settle()).toEqual(saved);
});

it('keeps the saved song when an app that knows nothing of charts uploads one over it', async () => {
  const saved = { ...song, updatedAt: 200 };
  await phone.put('songs', id, saved);
  await settle();
  put(`songs:${id}`, { ...draft, capo: 1, updatedAt: 300 });
  expect(await settle()).toEqual(saved);
});

it('stays thrown away when a chart of it gets an answer elsewhere, but a saved song that was edited does not', async () => {
  for (const d of [computer, phone]) await d.put('songs', id, draft);
  await settle();
  await phone.commit([{ store: 'songs', key: id }]);
  await computer.put('songs', id, { ...draft, capo: 1, updatedAt: 300 });
  expect(await settle()).toBeUndefined();

  await phone.put('songs', id, { ...song, updatedAt: 400 });
  await settle();
  await phone.commit([{ store: 'songs', key: id }]);
  await computer.put('songs', id, { ...song, capo: 1, updatedAt: 500 });
  expect(await settle()).toMatchObject({ capo: 1 });
});

it('stays away when it was removed on the phone and a computer stores it late', async () => {
  await phone.put('lessons', id, { ...record, ended: 'removed', updatedAt: 300 });
  await sync(phone);
  expect(await storeReading(jolene)).toBe(true);
  expect(await settle()).toBeUndefined();
  expect((await computer.get('lessons', id))?.ended).toBe('removed');
  expect(await computer.get('readings', id)).toBeUndefined();
});

it('is not stored again once deleted, with or without a record of its import', async () => {
  await computer.put('songs', id, song);
  await deleteSong(id);
  expect(await storeReading(jolene)).toBe(false);
  expect(await computer.get('lessons', id)).toMatchObject({ id, ended: 'removed' });
});
