import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import { openDb } from '../store/db';
import type { Meta } from '../store/model';
import { archive, doc } from './legacy.fixture';
import { catchUpLegacy } from './legacySync';
import { mergeRecord } from './mergeRecord';
import { importPractice } from './practiceFile';

// The old site's document as the server holds it, read by catchUpLegacy through these.
const old = vi.hoisted(() => ({ data: {} as Record<string, unknown> | null, cursor: null as object | null, archiveReads: 0 }));
vi.mock('firebase/firestore', () => ({
  doc: (_fs: unknown, ...path: string[]) => path,
  collection: () => ({}),
  getDocFromServer: async (path: string[]) => {
    const data = path.includes('records') ? old.cursor && { store: 'meta', key: 'legacy', value: JSON.stringify(old.cursor) } : old.data;
    return { exists: () => data !== null, data: () => data };
  },
  getDocsFromServer: async () => (old.archiveReads++, { docs: archive.map((a) => ({ id: a.id, data: () => a.data })) }),
}));

describe('catchUpLegacy through the store', () => {
  const fs = {} as Parameters<typeof catchUpLegacy>[0];

  it('brings the old days across once, drops a malformed one, and writes nothing the second time', async () => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    const db = await openDb('catch-up');
    old.data = { ...doc, dailyLogs: { ...doc.dailyLogs, '2026-07-05': 'not a day' } };
    old.archiveReads = 0;
    const dump = () => db.view(['days', 'meta'], async (r) => ({ days: await r.entries('days'), meta: await r.entries('meta') }));

    const first = await catchUpLegacy(fs, 'u1', async () => db, () => true);
    expect(first?.changed).toBeGreaterThan(0);
    const once = await dump();
    expect(Object.keys(once.days).sort()).toEqual(['2026-07-01', '2026-07-02']);
    // The converter skips a day that isn't a record (legacy.ts), before validation would log it.
    expect(once.meta.legacy).toMatchObject({ at: doc.updatedAt, day: '2026-07-02' });

    const second = await catchUpLegacy(fs, 'u1', async () => db, () => true);
    expect(second).toEqual({ marks: 0, changed: 0 });
    expect(await dump()).toEqual(once);
    // Nothing new, so the archive isn't even read.
    expect(old.archiveReads).toBe(1);
    db.close();
  });

  const start = async (name: string) => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    old.data = doc;
    old.cursor = null;
    const db = await openDb(name);
    const run = (live = () => true) => catchUpLegacy(fs, 'u1', async () => db, live);
    const read = () => db.view(['days', 'meta'], async (r) => ({ days: Object.keys(await r.entries('days')), legacy: (await r.entries('meta')).legacy as Meta['legacy'] }));
    return { db, run, read };
  };
  const late = { '2026-06-30': { date: '2026-06-30', completedTaskIds: ['spider'] } };

  it('takes a late day whose upload left the stamp older, or unchanged', async () => {
    const { db, run, read } = await start('late');
    await run();
    old.data = { ...doc, updatedAt: doc.updatedAt - 5000, dailyLogs: { ...doc.dailyLogs, ...late } };
    expect((await run())?.marks).toBe(1);
    old.data = { ...doc, updatedAt: doc.updatedAt - 5000, dailyLogs: { ...doc.dailyLogs, ...late, '2026-06-29': { date: '2026-06-29', completedTaskIds: ['spider'] } } };
    expect((await run())?.marks).toBe(1);
    expect((await read()).days).toContain('2026-06-29');
    db.close();
  });

  it("leaves out a day the account's cursor names, cleared on a device this one hasn't heard from", async () => {
    const { db, run, read } = await start('cleared');
    await run();
    old.data = { ...doc, updatedAt: doc.updatedAt + 5000, dailyLogs: { ...doc.dailyLogs, ...late } };
    old.cursor = { ...(await read()).legacy, days: ['2026-06-30', '2026-07-01', '2026-07-02'] };
    expect((await run())?.changed).toBe(0);
    expect((await read()).days).not.toContain('2026-06-30');
    db.close();
  });

  it('lists the days of a cursor from before they were listed, though the stamp has not moved', async () => {
    const { db, run, read } = await start('unlisted');
    await run();
    const { days, ...bare } = (await read()).legacy;
    await db.commit([{ store: 'meta', key: 'legacy', value: bare }]);
    await run();
    expect((await read()).legacy.days).toEqual(days);
    db.close();
  });

  it("keeps this device's cursor when a practice file brings an older one", async () => {
    const { db, run, read } = await start('file');
    await run();
    const { legacy } = await read();
    const bare = { at: 1, day: '2026-07-01', ids: [], note: false };
    expect(await importPractice(db, { kind: 'arpely-practice', version: 1, exportedAt: '', stores: { meta: { legacy: bare } } })).toEqual({ added: 0, changed: 0 });
    expect((await read()).legacy).toEqual(legacy);
    db.close();
  });

  it('says there is no old document, and writes nothing for a start that was replaced', async () => {
    const { db, run, read } = await start('replaced');
    await run(() => false);
    expect(await read()).toEqual({ days: [], legacy: undefined });
    old.data = null;
    expect(await run()).toBeNull();
    db.close();
  });
});

it("joins two devices' cursors, so what either has seen stays seen", () => {
  const a = { at: 5, day: '2026-07-02', ids: ['x'], note: true, days: ['2026-07-01', '2026-07-02'] };
  const b = { at: 9, day: '2026-07-02', ids: ['y'], note: false, days: ['2026-06-30', '2026-07-02'] };
  const both = { at: 9, day: '2026-07-02', ids: ['x', 'y'], note: true, days: ['2026-06-30', '2026-07-01', '2026-07-02'] };
  expect(mergeRecord('meta', a, b, true, 'legacy')).toEqual(both);
  expect(JSON.stringify(mergeRecord('meta', b, a, true, 'legacy'))).toBe(JSON.stringify(mergeRecord('meta', a, b, true, 'legacy')));
  // One side can't name what it has seen, so neither can the two together.
  const bare = { at: 9, day: '2026-07-03', ids: ['y'], note: false };
  expect(mergeRecord('meta', a, bare, true, 'legacy')).toEqual({ at: 9, day: '2026-07-03', ids: ['y'], note: false });
});
