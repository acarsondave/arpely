import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ImportRecord } from '../store/lessonSong';
import jolene from './fixtures/lessons/jolene.json';

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('indexedDB', new IDBFactory());
});
afterEach(() => vi.unstubAllGlobals());

const modules = async () => ({ ...(await import('./imports')), ...(await import('./savedSongs')), ...(await import('../songs/saveSong')), db: await (await import('../store/prefs')).appDb() });
const { id } = jolene;

it('stores what was read as a chart to check, once, however often it is offered', async () => {
  const { db, storeReading, savedSongs } = await modules();
  expect(await storeReading(jolene)).toBe(true);
  const chart = await db.get('songs', id);
  expect(chart).toMatchObject({ draft: true, title: 'Jolene' });
  expect(await db.get('readings', id)).toEqual(jolene);
  expect(await db.get('lessons', id)).toMatchObject({ ended: 'stored', video: { title: jolene.video.title } });
  expect(await storeReading({ ...jolene, title: 'Other' })).toBe(false);
  expect(await db.get('songs', id)).toEqual(chart);
  expect(savedSongs().get(id)).toEqual(chart);
});

it('doesn’t bring back a lesson that was removed, or a song that was deleted', async () => {
  const { db, storeReading, deleteSong } = await modules();
  const removed: ImportRecord = { id, link: 'x', place: 1, ended: 'removed', updatedAt: 1 };
  await db.commit([{ store: 'lessons', key: id, value: removed }]);
  expect(await storeReading(jolene)).toBe(false);
  expect(await db.get('songs', id)).toBeUndefined();
  await db.commit([{ store: 'lessons', key: id }]);
  await storeReading(jolene);
  await deleteSong(id);
  expect(await storeReading(jolene)).toBe(false);
  expect([await db.get('songs', id), await db.get('readings', id)]).toEqual([undefined, undefined]);
});

it('stores nothing of a damaged reading', async () => {
  const { db, storeReading } = await modules();
  await expect(storeReading({ ...jolene, parts: 'x' })).rejects.toThrow('damaged');
  expect(await db.get('lessons', id)).toBeUndefined();
});

it('stores one song when it is offered twice at the same moment', async () => {
  const { db, storeReading } = await modules();
  const kept = await Promise.all([storeReading(jolene), storeReading(jolene), storeReading(jolene)]);
  expect(kept.filter(Boolean)).toHaveLength(1);
  expect(await db.getAll('songs')).toHaveLength(1);
});
