import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDb, type Db } from '../store/db';
import { appDb, setPref } from '../store/prefs';
import { saveTiming } from '../songs/timings';
import { startSync, unsynced, type Sync, type SyncStatus } from './sync';

import { change, committed, day, fake, full, put, server } from './fakeFirestore';

vi.mock('firebase/firestore', () => import('./fakeFirestore'));

let db: Db;
let running: Sync[] = [];
/** Starts sync for `uid`, answers its listener with the server's documents and waits for the first upload. */
async function connect(uid = 'u1', onStatus: (s: SyncStatus) => void = () => {}) {
  let synced = false;
  const s = await startSync({ fs: {} as never, uid, db: async () => db, onApplied: () => {}, onStatus: (st) => {
    synced ||= st === 'synced';
    onStatus(st);
  } });
  running.push(s);
  fake.emit?.(full());
  await vi.waitFor(() => expect(synced).toBe(true), { timeout: 2000 });
  return s;
}
const disconnect = () => {
  running.forEach((s) => s.stop());
  running = [];
};

beforeEach(async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  db = await openDb('sync');
  server.clear();
  committed.length = 0;
  fake.gate = null;
  fake.lose = null;
});
afterEach(() => {
  disconnect();
  db.close();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('account sync when edits and uploads collide', () => {
  const D = '2026-12-01';
  const marksHere = async () => Object.keys((await db.get('days', D))?.marks ?? {}).sort();
  const marksThere = () => Object.keys(JSON.parse(server.get(`days:${D}`)?.value ?? '{}').marks ?? {}).sort();

  const capo = async () => (await db.view(['prefs'], (r) => r.entries('prefs'))) as { capo?: number };
  const setCapo = (value: number, at: number) => db.commit([{ store: 'prefs', key: 'capo', value }, { store: 'prefs', key: 'edited', value: { capo: at } }]);
  const capoThere = (value: number, at: number) => {
    put('prefs:capo', value);
    put('prefs:edited', { capo: at });
  };

  it.each([['here', 20, 10], ['there', 10, 20]] as const)('keeps the newer edit of a setting, made %s', async (_, here, there) => {
    capoThere(0, 1);
    const s = await connect();
    capoThere(5, there);
    await setCapo(3, here);
    await s.flush();
    const kept = here > there ? 3 : 5;
    expect((await capo()).capo).toBe(kept);
    expect(server.get('prefs:capo')?.value).toBe(String(kept));
    expect(JSON.parse(server.get('prefs:edited')?.value ?? '{}')).toEqual({ capo: 20 });
  });

  it.each([['here', 20, 10], ['there', 10, 20]] as const)('keeps the newer edit of a song timing, made %s', async (_, here, there) => {
    const timing = (end: number, updatedAt?: number) => ({ songId: 's1', videoId: 'v', at: [0], end, beatsPerBar: 4, ...(updatedAt && { updatedAt }) });
    put('timings:s1', timing(1));
    const s = await connect();
    put('timings:s1', timing(there, there));
    await db.commit([{ store: 'timings', key: 's1', value: timing(here, here) }]);
    await s.flush();
    expect((await db.get('timings', 's1'))?.end).toBe(20);
    expect(JSON.parse(server.get('timings:s1')?.value ?? '{}').end).toBe(20);
  });

  it('rejects a flush whose upload failed, says so, and uploads on the next one', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    const seen: string[] = [];
    const s = await connect('u1', (st) => seen.push(st));
    seen.length = 0;
    let fail: (e: Error) => void = () => {};
    fake.gate = new Promise<void>((_, no) => (fail = no));
    await db.commit([{ store: 'days', key: D, value: day(D, ['t1']) as never }]);
    const upload = expect(s.flush()).rejects.toThrow('unavailable');
    await vi.waitFor(() => expect(fake.gate).toBeNull());
    fail(new Error('unavailable'));
    await upload;
    expect(seen.at(-1)).toBe('failed');
    expect(await unsynced(db, 'u1')).toBe(true);
    await s.flush();
    expect(marksThere()).toEqual(['t1']);
  });

  it('tries no upload while offline, and uploads once back online', async () => {
    const browser = new EventTarget();
    vi.stubGlobal('window', browser);
    const net = { onLine: true };
    vi.stubGlobal('navigator', net);
    const seen: string[] = [];
    await connect('u1', (st) => seen.push(st));
    committed.length = 0;
    net.onLine = false;
    await db.commit([{ store: 'days', key: D, value: day(D, ['t1']) as never }]);
    await vi.waitFor(() => expect(seen.at(-1)).toBe('offline'), { timeout: 3000 });
    expect(committed).toEqual([]);
    net.onLine = true;
    browser.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(marksThere()).toEqual(['t1']));
  });

  it('keeps a record it just uploaded when the listener starts again on a list from before it', async () => {
    vi.stubGlobal('window', new EventTarget());
    const s = await connect();
    const before = full();
    await db.commit([{ store: 'days', key: D, value: day(D, ['t1']) as never }]);
    await s.flush();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    fake.fail?.(new Error('listener lost'));
    vi.advanceTimersByTime(15_000);
    vi.useRealTimers();
    fake.emit?.(before);
    await s.flush();
    await vi.waitFor(async () => expect(await unsynced(db, 'u1')).toBe(false));
    expect(await marksHere()).toEqual(['t1']);
    expect(marksThere()).toEqual(['t1']);
  });

  it('gives up on a stalled upload, so a change from another device lands and the late upload does not', async () => {
    const s = await connect();
    let release = () => {};
    fake.gate = new Promise<void>((ok) => (release = ok));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await db.commit([{ store: 'days', key: D, value: day(D, ['t1']) as never }]);
    const upload = expect(s.flush()).rejects.toThrow('timed out');
    await vi.waitUntil(() => !fake.gate);
    const other = '2026-12-02';
    put(`days:${other}`, day(other, ['phone']));
    fake.emit?.(change(`days:${other}`, server.get(`days:${other}`) as never));
    vi.advanceTimersByTime(20_000);
    vi.useRealTimers();
    await upload;
    await vi.waitFor(async () => expect((await db.get('days', other))?.marks).toHaveProperty('phone'));
    committed.length = 0;
    release();
    await new Promise((ok) => setTimeout(ok, 10));
    expect(committed).toEqual([]);
    await s.flush();
    expect(marksThere()).toEqual(['t1']);
  });

  it.each([false, true])('knows an upload that landed with its answer lost, after a later one failed too (listener heard first: %s)', async (heard) => {
    const s = await connect();
    const save = (marks: string[]) => db.commit([{ store: 'days', key: D, value: day(D, marks) as never }]);
    await save(['t1']);
    fake.lose = new Error('answer lost');
    await expect(s.flush()).rejects.toThrow('answer lost');
    expect(marksThere()).toEqual(['t1']);
    await save(['t2']);
    let fail: (e: Error) => void = () => {};
    fake.gate = new Promise<void>((_, no) => (fail = no));
    const second = expect(s.flush()).rejects.toThrow('unavailable');
    await vi.waitFor(() => expect(fake.gate).toBeNull());
    fail(new Error('unavailable'));
    await second;
    if (heard) fake.emit?.(change(`days:${D}`, server.get(`days:${D}`) as never));
    await s.flush();
    expect(marksThere()).toEqual(['t2']);
    expect(await marksHere()).toEqual(['t2']);
  });

  /** A flush that fails with nothing landed. */
  const failFlush = async (s: Awaited<ReturnType<typeof connect>>) => {
    let fail: (e: Error) => void = () => {};
    fake.gate = new Promise<void>((_, no) => (fail = no));
    const failed = expect(s.flush()).rejects.toThrow('unavailable');
    await vi.waitFor(() => expect(fake.gate).toBeNull());
    fail(new Error('unavailable'));
    await failed;
  };

  /** These records as another device just left them, in one live snapshot. */
  const live = (...ids: string[]) => ({
    ...full(),
    docChanges: () => ids.map((id) => ({ type: server.has(id) ? 'modified' : 'removed', doc: { id, data: () => server.get(id) } })),
  });

  it('knows a second lost upload as its own when it lands after the first was heard', async () => {
    const s = await connect();
    const save = (marks: string[]) => db.commit([{ store: 'days', key: D, value: day(D, marks) as never }]);
    for (const mark of ['t1', 't2']) {
      await save([mark]);
      await failFlush(s);
    }
    put(`days:${D}`, day(D, ['t1']));
    fake.emit?.(live(`days:${D}`));
    await vi.waitFor(async () => expect(JSON.parse((await db.get('syncBase', `u1/days:${D}`)) ?? 'null')).toEqual(day(D, ['t1'])));
    // The second lands unheard, under an edit made since.
    put(`days:${D}`, day(D, ['t2']));
    await save(['t3']);
    await s.flush();
    expect(marksThere()).toEqual(['t3']);
    expect(await marksHere()).toEqual(['t3']);
  });

  it('uploads a removed setting beside its edit time when there is more than one transaction holds', async () => {
    capoThere(5, 1);
    const s = await connect();
    const dates = Array.from({ length: 120 }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10));
    await db.commit(dates.map((d) => ({ store: 'days', key: d, value: day(d, ['t1']) as never })));
    await db.commit([{ store: 'prefs', key: 'capo' }, { store: 'prefs', key: 'edited', value: { capo: 10 } }]);
    committed.length = 0;
    await s.flush();
    expect(committed.map((c) => c.length)).toEqual([100, 22]);
    expect(committed[0]?.slice(0, 2).sort()).toEqual(['delete prefs:capo', 'set prefs:edited']);
  });

  it('takes a value set on another device that a failed upload here had tried and put back', async () => {
    capoThere(0, 1);
    const s = await connect();
    await setCapo(3, 10);
    await failFlush(s);
    await setCapo(0, 20);
    await s.flush();
    capoThere(3, 30);
    fake.emit?.(live('prefs:capo', 'prefs:edited'));
    await vi.waitFor(async () => expect((await capo()).capo).toBe(3));
    await s.flush();
    expect(server.get('prefs:capo')?.value).toBe('3');
  });

  it('takes a day removed on another device after a removal here failed and was undone', async () => {
    put(`days:${D}`, day(D, ['t1']));
    const s = await connect();
    await db.commit([{ store: 'days', key: D, value: undefined }]);
    await failFlush(s);
    await db.commit([{ store: 'days', key: D, value: day(D, ['t1']) as never }]);
    await s.flush();
    server.delete(`days:${D}`);
    fake.emit?.(live(`days:${D}`));
    await vi.waitFor(async () => expect(await marksHere()).toEqual([]));
    await s.flush();
    expect(server.has(`days:${D}`)).toBe(false);
  });

  it('never uploads a setting without its edit time', async () => {
    capoThere(0, 1);
    const s = await connect();
    put('prefs:edited', { capo: 1, voice: 5 });
    committed.length = 0;
    await setCapo(3, 10);
    await s.flush();
    expect(committed.filter((c) => c.includes('set prefs:capo') !== c.includes('set prefs:edited'))).toEqual([]);
    expect(server.get('prefs:capo')?.value).toBe('3');
    expect(JSON.parse(server.get('prefs:edited')?.value ?? '{}')).toEqual({ capo: 10, voice: 5 });
  });

  it('times a setting and a song timing as they are saved', async () => {
    const before = Date.now();
    await setPref('capo', 2);
    await saveTiming({ songId: 's1', videoId: 'v', at: [0], end: 1, beatsPerBar: 4, updatedAt: 1 });
    const saved = await appDb();
    expect(((await saved.get('prefs', 'edited')) as { capo: number }).capo).toBeGreaterThanOrEqual(before);
    expect((await saved.get('timings', 's1'))?.updatedAt).toBeGreaterThanOrEqual(before);
    saved.close();
  });
});
