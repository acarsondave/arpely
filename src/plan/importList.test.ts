import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import jolene from './fixtures/lessons/jolene.json';

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('indexedDB', new IDBFactory());
});
afterEach(() => vi.unstubAllGlobals());

const modules = async () => ({ ...(await import('./importList')), ...(await import('./imports')), ...(await import('./savedSongs')), db: await (await import('../store/prefs')).appDb() });
type Modules = Awaited<ReturnType<typeof modules>>;
const inOrder = async ({ allImports }: Modules) => [...(await allImports()).values()].filter((r) => !r.ended).sort((a, b) => a.place - b.place).map((r) => r.link);
const { id } = jolene;

it('adds lessons to the end of the line, in the order they were pasted', async () => {
  const m = await modules();
  await m.addImports([{ link: 'a' }, { link: 'b' }]);
  await m.addImports([{ link: 'c' }]);
  expect(await inOrder(m)).toEqual(['a', 'b', 'c']);
});

it('moves lessons among the places they hold, and leaves the others alone', async () => {
  const m = await modules();
  const [a = '', , c = ''] = await m.addImports([{ link: 'a' }, { link: 'b' }, { link: 'c' }]);
  await m.orderImports([c, a]);
  expect(await inOrder(m)).toEqual(['c', 'b', 'a']);
});

it('can order lessons that two devices gave the same place', async () => {
  const m = await modules();
  await m.db.commit(['a', 'b'].map((k) => ({ store: 'lessons', key: k, value: { id: k, link: k, place: 1, updatedAt: 1 } })));
  await m.orderImports(['b', 'a']);
  expect(await inOrder(m)).toEqual(['b', 'a']);
});

it('names a lesson once, without dating it as something a person did', async () => {
  const m = await modules();
  const [a = ''] = await m.addImports([{ link: 'a' }]);
  const before = await m.db.get('lessons', a);
  const video = { id: 'v', title: 'One', by: '', seconds: null };
  await m.nameImport(a, video);
  await m.nameImport(a, { ...video, title: 'Two' });
  expect(await m.db.get('lessons', a)).toEqual({ ...before, video });
});

it('takes a lesson off and puts it back where it was', async () => {
  const m = await modules();
  const [, b = ''] = await m.addImports([{ link: 'a' }, { link: 'b' }, { link: 'c' }]);
  const back = await m.removeImport(b);
  expect(await inOrder(m)).toEqual(['a', 'c']);
  expect(await m.removeImport(b)).toBeNull();
  const removed = await m.db.get('lessons', b);
  await back?.();
  expect(await inOrder(m)).toEqual(['a', 'b', 'c']);
  // Later than the removal, so another device that heard of that one takes this instead.
  expect((await m.db.get('lessons', b))?.updatedAt).toBeGreaterThan(removed?.updatedAt ?? Infinity);
});

it('takes a chart to check off with its lesson, and Undo brings back both with the first reading', async () => {
  const m = await modules();
  await m.storeReading(jolene);
  const chart = await m.db.get('songs', id);
  const back = await m.removeImport(id);
  expect([await m.db.get('songs', id), await m.db.get('readings', id), m.savedSongs().get(id)]).toEqual([undefined, undefined, undefined]);
  await back?.();
  expect(await m.db.get('songs', id)).toEqual({ ...chart, updatedAt: expect.any(Number) });
  expect(await m.db.get('readings', id)).toEqual(jolene);
  expect(m.savedSongs().get(id)?.title).toBe('Jolene');
});

it('leaves a song that another device saved before Undo was pressed', async () => {
  const m = await modules();
  await m.storeReading(jolene);
  const saved: Record<string, unknown> = { ...(await m.db.get('songs', id)), title: 'Mine now' };
  delete saved.draft;
  const back = await m.removeImport(id);
  await m.db.commit([{ store: 'songs', key: id, value: saved }] as never);
  await back?.();
  expect(await m.db.get('songs', id)).toEqual(saved);
});

it('never removes a song that has been saved', async () => {
  const m = await modules();
  await m.storeReading(jolene);
  const song: Record<string, unknown> = { ...(await m.db.get('songs', id)) };
  delete song.draft;
  await m.db.commit([{ store: 'songs', key: id, value: song }] as never);
  expect(await m.removeImport(id)).toBeNull();
  expect(await m.db.get('songs', id)).toEqual(song);
});

const V = '_BMTs2ybeUE';
it('keeps one of a lesson that was pasted again before Undo', async () => {
  const m = await modules();
  const [a = ''] = await m.addImports([{ link: `https://youtu.be/${V}` }]);
  const back = await m.removeImport(a);
  const [b] = await m.addImports([{ link: `https://www.youtube.com/watch?v=${V}` }]);
  expect(await back?.()).toBe(b);
  expect(await inOrder(m)).toEqual([`https://www.youtube.com/watch?v=${V}`]);
});

it('puts back one of two rows of the same lesson that were both there before', async () => {
  const m = await modules();
  const [a] = await m.addImports([{ link: `https://youtu.be/${V}` }]);
  const here = await m.db.get('lessons', a as string);
  await m.db.update(['lessons'], async () => ({ ops: here ? [{ store: 'lessons', key: 'my-phone', value: { ...here, id: 'my-phone' } }] : [], result: undefined }));
  const back = await m.removeImport(a as string);
  expect(await back?.()).toBe(a);
  expect((await m.db.getAll('lessons')).filter((r) => !r.ended)).toHaveLength(2);
});

it('offers the way back of a removal even if this connection to storage closes right after it', async () => {
  const m = await modules();
  await m.storeReading(jolene);
  const later = vi.spyOn(m.db, 'getAll').mockRejectedValue(new Error('closing'));
  const back = await m.removeImport(id);
  later.mockRestore();
  m.db.close();
  expect(await back?.()).toBe(id);
  const db = await (await import('../store/prefs')).appDb();
  expect((await db.get('songs', id))?.title).toBe('Jolene');
});

it('puts a removed chart back even when its link was pasted again', async () => {
  const m = await modules();
  await m.storeReading(jolene);
  const back = await m.removeImport(id);
  await m.addImports([{ link: `https://youtu.be/${jolene.video.id}` }]);
  expect(await back?.()).toBe(id);
  expect((await m.db.get('songs', id))?.title).toBe('Jolene');
  expect(await inOrder(m)).toEqual([`https://youtu.be/${jolene.video.id}`]);
});

it('lets the new one stand if it is a chart by then', async () => {
  const m = await modules();
  const [a = ''] = await m.addImports([{ link: `https://youtu.be/${jolene.video.id}` }]);
  const back = await m.removeImport(a);
  await m.storeReading(jolene);
  await back?.();
  expect(await inOrder(m)).toEqual([]);
  expect(await m.db.getAll('songs')).toHaveLength(1);
});

it('doesn’t put one person’s lesson back into the library of the next', async () => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  const m = await modules();
  const { claimDevice } = await import('../account/claim');
  await claimDevice(m.db, 'one');
  const [a = ''] = await m.addImports([{ link: 'a' }]);
  const back = await m.removeImport(a);
  await claimDevice(m.db, 'two');
  await back?.();
  expect(await inOrder(m)).toEqual([]);
});

it('takes off a chart that has no place in the list', async () => {
  const m = await modules();
  await m.storeReading(jolene);
  await m.db.commit([{ store: 'lessons', key: id, value: undefined }] as never);
  const back = await m.removeImport(id);
  expect(await m.db.get('songs', id)).toBeUndefined();
  await back?.();
  expect((await m.db.get('songs', id))?.title).toBe('Jolene');
});
