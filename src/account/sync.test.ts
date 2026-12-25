import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDb, type Db } from '../store/db';
import { startSync, unsynced, type Sync } from './sync';

import { change, committed, day, fake, full, put, server } from './fakeFirestore';

vi.mock('firebase/firestore', () => import('./fakeFirestore'));

let db: Db;
let running: Sync[] = [];
/** Starts sync for `uid`, answers its listener with the server's documents and waits for the first upload. */
async function connect(uid = 'u1') {
  let synced = false;
  const s = await startSync({ fs: {} as never, uid, db: async () => db, onApplied: () => {}, onStatus: (st) => (synced ||= st === 'synced') });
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
});
afterEach(() => {
  disconnect();
  db.close();
  vi.unstubAllGlobals();
});

describe('account sync', () => {
  it('keeps a record deleted on another device deleted after a relaunch', async () => {
    put('days:2026-12-01', day('2026-12-01', ['t1']));
    await connect();
    expect(await db.get('days', '2026-12-01')).toBeTruthy();
    disconnect();

    server.delete('days:2026-12-01');
    await connect();
    expect(await db.get('days', '2026-12-01')).toBeUndefined();
    expect(server.has('days:2026-12-01')).toBe(false);
  });

  it('takes the account’s copy of a record unchanged here, so a mark removed elsewhere stays removed', async () => {
    put('days:2026-12-01', day('2026-12-01', ['t1', 't2']));
    await connect();
    disconnect();

    put('days:2026-12-01', day('2026-12-01', ['t1']));
    await connect();
    expect(Object.keys((await db.get('days', '2026-12-01'))?.marks ?? {})).toEqual(['t1']);
  });

  it('keeps and re-uploads a record changed here that another device deleted', async () => {
    put('days:2026-12-01', day('2026-12-01', ['t1']));
    await connect();
    disconnect();

    await db.commit([{ store: 'days', key: '2026-12-01', value: day('2026-12-01', ['t1', 't3']) as never }]);
    server.delete('days:2026-12-01');
    await connect();
    expect(JSON.parse(server.get('days:2026-12-01')?.value ?? '{}').marks).toHaveProperty('t3');
  });

  it('uploads only what changed, and deletes what was deleted here', async () => {
    put('days:2026-12-01', day('2026-12-01', ['t1']));
    put('days:2026-12-02', day('2026-12-02', ['t1']));
    const s = await connect();
    committed.length = 0;

    await db.commit([
      { store: 'days', key: '2026-12-01' },
      { store: 'days', key: '2026-12-03', value: day('2026-12-03', ['t2']) as never },
    ]);
    await s.flush();
    expect(committed.flat().sort()).toEqual(['delete days:2026-12-01', 'set days:2026-12-03']);
    expect([...server.keys()].sort()).toEqual(['days:2026-12-02', 'days:2026-12-03']);
  });

  it('knows what never reached the account, and refuses to flush it before connecting', async () => {
    await connect();
    expect(await unsynced(db, 'u1')).toBe(false);
    disconnect();

    await db.commit([{ store: 'days', key: '2026-12-04', value: day('2026-12-04', ['t1']) as never }]);
    expect(await unsynced(db, 'u1')).toBe(true);
    // Another account's base says nothing about this one.
    expect(await unsynced(db, 'u2')).toBe(true);

    const offline = await startSync({ fs: {} as never, uid: 'u1', db: async () => db, onApplied: () => {}, onStatus: () => {} });
    running.push(offline);
    await expect(offline.flush()).rejects.toThrow('not connected');
  });

  const D = '2026-12-01';
  const marksHere = async () => Object.keys((await db.get('days', D))?.marks ?? {}).sort();
  const marksThere = () => Object.keys(JSON.parse(server.get(`days:${D}`)?.value ?? '{}').marks ?? {}).sort();

  it('keeps what was cleared here cleared when the app closed before it uploaded', async () => {
    put(`days:${D}`, day(D, ['t1', 't2']));
    put('days:2026-12-02', day('2026-12-02', ['t1']));
    await connect();
    disconnect();

    await db.commit([
      { store: 'days', key: D, value: day(D, ['t2']) as never },
      { store: 'days', key: '2026-12-02' },
    ]);
    await connect();
    expect(await marksHere()).toEqual(['t2']);
    expect(marksThere()).toEqual(['t2']);
    expect(await db.get('days', '2026-12-02')).toBeUndefined();
    expect(server.has('days:2026-12-02')).toBe(false);
  });

  it.each([
    ['another device', ['t1', 't3'], ['t2']],
    ['another device, its day left empty', ['t1', 't3'], []],
    ['this device', ['t2'], ['t1', 't3']],
    ['this device, its day left empty', [], ['t1', 't3']],
  ])('keeps a mark cleared on %s cleared when both changed the day', async (_, here, there) => {
    put(`days:${D}`, day(D, ['t1']));
    await connect();
    disconnect();

    await db.commit([{ store: 'days', key: D, value: here.length ? (day(D, here) as never) : undefined }]);
    if (there.length) put(`days:${D}`, day(D, there));
    else server.delete(`days:${D}`);
    await connect();
    const kept = [...here, ...there].filter((t) => t !== 't1').sort();
    expect(await marksHere()).toEqual(kept);
    expect(marksThere()).toEqual(kept);
  });

  it('merges a clear that arrives live into a day changed here', async () => {
    put(`days:${D}`, day(D, ['t1']));
    await connect();
    await db.commit([{ store: 'days', key: D, value: day(D, ['t1', 't3']) as never }]);
    const theirs = { store: 'days', key: D, value: JSON.stringify(day(D, ['t2'])) };
    server.set(`days:${D}`, theirs);
    fake.emit?.(change(`days:${D}`, theirs));
    await vi.waitFor(async () => expect(await marksHere()).toEqual(['t2', 't3']));
  });

  it('records no base for a store only a newer build knows, so updating does not delete it', async () => {
    put('drills:x', { id: 'x' });
    await connect();
    const bases = await db.update(['syncBase'], async (r) => ({ ops: [], result: Object.keys(await r.entries('syncBase')) }));
    expect(bases.filter((k) => k.includes('drills'))).toEqual([]);
    expect(server.has('drills:x')).toBe(true);
  });

  it('overwrites a malformed account copy with the record here, so nothing stays unsynced', async () => {
    server.set('days:2026-12-01', { store: 'days', key: '2026-12-01', value: '{"date":"2026-11-30"}' });
    await db.commit([{ store: 'days', key: '2026-12-01', value: day('2026-12-01', ['t1']) as never }]);
    await connect();
    expect(JSON.parse(server.get('days:2026-12-01')?.value ?? '{}').marks).toHaveProperty('t1');
    expect(await unsynced(db, 'u1')).toBe(false);
  });

  it('merges with practice another device logged while this one was offline, instead of replacing it', async () => {
    put('days:2026-12-01', day('2026-12-01', ['t1']));
    const s = await connect();
    // The other device's tick is in the account, and this one hasn't heard of it yet.
    put('days:2026-12-01', day('2026-12-01', ['t1', 'phone']));
    await db.commit([{ store: 'days', key: '2026-12-01', value: day('2026-12-01', ['t1', 'desktop']) as never }]);
    await s.flush();
    expect(Object.keys(JSON.parse(server.get('days:2026-12-01')?.value ?? '{}').marks).sort()).toEqual(['desktop', 'phone', 't1']);
    expect(Object.keys((await db.get('days', '2026-12-01'))?.marks ?? {}).sort()).toEqual(['desktop', 'phone', 't1']);
    expect(await unsynced(db, 'u1')).toBe(false);
  });

  it('keeps a record another device changed when this one deleted the older copy', async () => {
    put('days:2026-12-01', day('2026-12-01', ['t1']));
    const s = await connect();
    put('days:2026-12-01', day('2026-12-01', ['t1', 'phone']));
    await db.commit([{ store: 'days', key: '2026-12-01' }]);
    await s.flush();
    expect(JSON.parse(server.get('days:2026-12-01')?.value ?? '{}').marks).toHaveProperty('phone');
    expect((await db.get('days', '2026-12-01'))?.marks).toHaveProperty('phone');
  });

  it('ignores the echo of its own upload, so a mark removed meanwhile stays removed', async () => {
    put('days:2026-12-01', day('2026-12-01', ['t1']));
    const s = await connect();
    let release = () => {};
    fake.gate = new Promise<void>((ok) => (release = ok));
    const sent = day('2026-12-01', ['t1', 't2']);
    await db.commit([{ store: 'days', key: '2026-12-01', value: sent as never }]);
    const upload = s.flush();
    await vi.waitFor(() => expect(fake.gate).toBeNull());
    // The upload is in flight: the mark comes off here, then the server echoes what was sent.
    await db.commit([{ store: 'days', key: '2026-12-01', value: day('2026-12-01', ['t1']) as never }]);
    const echo = { store: 'days', key: '2026-12-01', value: JSON.stringify(sent) };
    fake.emit?.(change('days:2026-12-01', echo, true));
    fake.emit?.(change('days:2026-12-01', echo));
    release();
    await upload;
    await s.flush();
    expect(Object.keys((await db.get('days', '2026-12-01'))?.marks ?? {})).toEqual(['t1']);
    expect(Object.keys(JSON.parse(server.get('days:2026-12-01')?.value ?? '{}').marks)).toEqual(['t1']);
  });

  it('keeps its merge when the listener then delivers the older copy it merged', async () => {
    const id = 'days:2026-12-01';
    put(id, day('2026-12-01', ['t1']));
    const s = await connect();
    put(id, day('2026-12-01', ['t1', 'phone']));
    const phone = { ...(server.get(id) as NonNullable<ReturnType<typeof server.get>>) };
    await db.commit([{ store: 'days', key: '2026-12-01', value: day('2026-12-01', ['t1', 'desktop']) as never }]);
    const upload = s.flush();
    fake.emit?.(change(id, phone));
    await upload;
    // A second flush queues behind the listener's change, so it has been handled by now.
    await s.flush();
    expect(Object.keys((await db.get('days', '2026-12-01'))?.marks ?? {}).sort()).toEqual(['desktop', 'phone', 't1']);
  });

  it('keeps the newer edit of a routine, whichever device reconnects', async () => {
    const routine = (name: string, updatedAt: number) => ({ id: 'r1', name, chords: [], tasks: [], createdAt: 1, updatedAt });
    for (const [here, there] of [[2, 3], [3, 2]] as const) {
      put('routines:r1', routine('start', 1));
      const s = await connect();
      put('routines:r1', routine('there', there));
      await db.commit([{ store: 'routines', key: 'r1', value: routine('here', here) as never }]);
      await s.flush();
      const newer = here > there ? 'here' : 'there';
      expect(JSON.parse(server.get('routines:r1')?.value ?? '{}').name).toBe(newer);
      expect((await db.get('routines', 'r1'))?.name).toBe(newer);
      disconnect();
    }
  });

  it('writes nothing here once stopped, even with an upload in flight', async () => {
    const id = 'days:2026-12-01';
    put(id, day('2026-12-01', ['t1']));
    const s = await connect();
    let release = () => {};
    fake.gate = new Promise<void>((ok) => (release = ok));
    put(id, day('2026-12-01', ['t1', 'phone']));
    await db.commit([{ store: 'days', key: '2026-12-01', value: day('2026-12-01', ['t1', 'desktop']) as never }]);
    const upload = s.flush();
    await vi.waitFor(() => expect(fake.gate).toBeNull());
    s.stop();
    release();
    await upload;
    expect(Object.keys((await db.get('days', '2026-12-01'))?.marks ?? {}).sort()).toEqual(['desktop', 't1']);
  });
});
