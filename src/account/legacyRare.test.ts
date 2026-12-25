/* The rare catch-up cases, through the store: practice that was missed, or came back. */
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { openDb, type Db } from '../store/db';
import type { DayLog, Meta, RoutineVersion } from '../store/model';
import { doc } from './legacy.fixture';
import { NOTHING_SEEN } from './legacyCursor';
import { mergeCursor } from './legacySeen';
import { catchUpLegacy, migrateLegacy } from './legacySync';

type Old = Record<string, unknown> | null;
const account = vi.hoisted(() => ({ old: null as Old, records: {} as Record<string, unknown> }));
vi.mock('firebase/firestore', () => {
  const record = (id: string) => ({ store: id.split(':')[0], key: id.split(':')[1], value: JSON.stringify(account.records[id]) });
  return {
    doc: (_fs: unknown, ...path: string[]) => path,
    collection: (_fs: unknown, ...path: string[]) => path,
    query: (path: string[], max: number) => [...path, max],
    limit: (max: number) => max,
    getDocFromServer: async (path: string[]) => {
      const id = path[3];
      const data = id ? account.records[id] && record(id) : account.old;
      return { exists: () => Boolean(data), data: () => data };
    },
    getDocsFromServer: async (path: (string | number)[]) => ({
      docs: path.includes('records') ? Object.keys(account.records).sort().slice(0, Number(path.at(-1))).map((id) => ({ id, data: () => record(id) })) : [],
    }),
  };
});

const fs = {} as Parameters<typeof catchUpLegacy>[0];
const run = (db: Db) => catchUpLegacy(fs, 'u1', async () => db, () => true);
const read = (db: Db) =>
  db.view(['days', 'meta', 'routines', 'history'], async (r) => ({
    days: (await r.entries('days')) as Record<string, DayLog>,
    legacy: (await r.entries('meta')).legacy as Meta['legacy'],
    routines: Object.keys(await r.entries('routines')),
    history: Object.values(await r.entries('history')) as RoutineVersion[],
  }));
const ticks = (date: string, ...completedTaskIds: string[]) => ({ [date]: { date, completedTaskIds } });
const marks = async (db: Db, date: string) => Object.keys((await read(db)).days[date]?.marks ?? {}).sort();

let db: Db;
beforeEach(async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 6, 10, 12) });
  account.old = null;
  account.records = {};
  db = await openDb('rare');
});
afterEach(() => {
  db.close();
  vi.useRealTimers();
});

it('brings same-day ticks to someone who started here and opened Daily Fret later', async () => {
  await db.commit([{ store: 'days', key: '2026-07-10', value: { date: '2026-07-10', marks: { mine: { at: 1 } } } }]);
  expect(await run(db)).toBeNull();
  expect((await read(db)).legacy).toEqual(NOTHING_SEEN);
  account.old = { ...doc, dailyLogs: ticks('2026-07-10', 'spider') };
  await run(db);
  expect(await marks(db, '2026-07-10')).toEqual(['mine', 'spider']);
});

it('still moves an account whose only record is a cursor that saw nothing, and not one whose cursor saw practice', async () => {
  account.old = doc;
  account.records = { 'meta:legacy': { ...NOTHING_SEEN, at: 5, day: '2026-07-02', routines: ['r1'] } };
  expect(await migrateLegacy(fs, 'u1', async () => db)).toBeNull();
  account.records = { 'meta:legacy': NOTHING_SEEN };
  await db.commit([{ store: 'syncBase', key: 'u1/meta:legacy', value: JSON.stringify(NOTHING_SEEN) }]);
  account.records = { 'meta:legacy': NOTHING_SEEN, 'routines:mine': { id: 'mine' } };
  expect(await migrateLegacy(fs, 'u1', async () => db)).toBeNull();
  account.records = { 'meta:legacy': NOTHING_SEEN };
  await db.commit([{ store: 'meta', key: 'legacy', value: NOTHING_SEEN }, { store: 'meta', key: 'onboarding', value: { status: 'completed', step: 3, chords: [], heard: [], module: null, mic: false } }]);
  expect((await migrateLegacy(fs, 'u1', async () => db))?.routines).toBe(1);
  expect((await read(db)).legacy.routines).toEqual(['r1']);
});

it('keeps taking ticks added later today when a wrong clock logged a day months ahead', async () => {
  const ahead = ticks('2026-12-01', 'spider');
  account.old = { ...doc, dailyLogs: { ...ahead, ...ticks('2026-07-10', 'spider') } };
  await run(db);
  expect((await read(db)).legacy).toMatchObject({ day: '2026-07-10', days: ['2026-07-10', '2026-12-01'] });
  expect(await marks(db, '2026-12-01')).toEqual(['spider']);
  // Cleared here, the day ahead stays cleared.
  await db.commit([{ store: 'days', key: '2026-12-01', value: { date: '2026-12-01', marks: {} } }]);
  account.old = { ...doc, updatedAt: doc.updatedAt + 1, dailyLogs: { ...ahead, ...ticks('2026-07-10', 'spider', 'song') } };
  await run(db);
  expect(await marks(db, '2026-07-10')).toEqual(['song', 'spider']);
  expect(await marks(db, '2026-12-01')).toEqual([]);
  // Its date comes, and it is practised for real.
  vi.setSystemTime(new Date(2026, 11, 1, 12));
  account.old = { ...doc, updatedAt: doc.updatedAt + 2, dailyLogs: { ...ticks('2026-12-01', 'spider', 'song'), ...ticks('2026-07-10', 'spider', 'song') } };
  await run(db);
  expect(await marks(db, '2026-12-01')).toContain('song');
});

it('goes back to today from a cursor an older build left on a day months ahead', async () => {
  await db.commit([{ store: 'meta', key: 'legacy', value: { at: doc.updatedAt, day: '2026-12-01', ids: ['spider'], note: false, days: ['2026-07-10', '2026-12-01'] } }]);
  account.old = { ...doc, updatedAt: doc.updatedAt + 1, dailyLogs: { ...ticks('2026-12-01', 'spider'), ...ticks('2026-07-10', 'song') } };
  await run(db);
  expect(await marks(db, '2026-07-10')).toEqual(['song']);
  expect((await read(db)).legacy).toMatchObject({ day: '2026-07-10', days: ['2026-07-10', '2026-12-01'] });
});

it.each([
  ['with its days listed', ['2026-07-01', '2026-07-10', '2026-12-01']],
  ['from before days were listed', undefined],
])('brings back no day removed here when a cursor %s goes back', async (_, days) => {
  await db.commit([{ store: 'meta', key: 'legacy', value: { at: 1, day: '2026-12-01', ids: ['spider'], note: false, ...(days && { days }) } }]);
  account.old = { ...doc, dailyLogs: { ...ticks('2026-07-01', 'spider'), ...ticks('2026-07-10', 'song'), ...ticks('2026-12-01', 'spider') } };
  await run(db);
  account.old = { ...account.old, updatedAt: doc.updatedAt + 1 };
  await run(db);
  expect(Object.keys((await read(db)).days)).toEqual(['2026-07-10']);
});

it('brings back no old day after a device whose clock is years behind has caught up', async () => {
  await db.commit([{ store: 'meta', key: 'legacy', value: { at: 1, day: '2026-07-02', ids: ['spider'], note: false, days: ['2026-07-01', '2026-07-02'], routines: ['r1'] } }]);
  account.old = { ...doc, dailyLogs: { ...ticks('2026-07-01', 'spider'), ...ticks('2026-07-02', 'spider') } };
  vi.setSystemTime(new Date(2020, 0, 1));
  await run(db);
  expect((await read(db)).days).toEqual({});
  vi.setSystemTime(new Date(2026, 6, 10, 12));
  account.old = { ...account.old, updatedAt: doc.updatedAt + 1 };
  await run(db);
  expect(Object.keys((await read(db)).days)).toEqual(['2026-07-02']);
});

it('keeps what was seen today when an older build syncs back a cursor on a day months ahead', () => {
  const days = ['2026-07-10', '2026-12-01'];
  const joined = mergeCursor({ at: 2, day: '2026-07-10', ids: ['spider'], days, routines: ['r1'] }, { at: 1, day: '2026-12-01', ids: ['x'], days });
  expect(joined).toMatchObject({ day: '2026-07-10', ids: ['spider'], routines: ['r1'] });
});

it("leaves out a routine the account's cursor names, deleted on a device this one hasn't heard from", async () => {
  account.old = doc;
  account.records = { 'meta:legacy': { ...NOTHING_SEEN, at: 1, routines: ['r1'] } };
  await db.commit([{ store: 'meta', key: 'legacy', value: NOTHING_SEEN }]);
  await run(db);
  expect((await read(db)).routines).toEqual([]);
  expect((await read(db)).legacy.routines).toEqual(['r1']);
});

it('keeps a version for each unknown task of a document with no stamp, and stops reading it once nothing is new', async () => {
  const unstamped: Record<string, unknown> = { ...doc };
  delete unstamped.updatedAt;
  const [r1] = doc.routines;
  const withTask = (...ids: string[]) => [{ ...r1, tasks: ids.map((id) => ({ id, title: `Title ${id}`, duration: '2' })) }];
  account.old = { ...unstamped, dailyLogs: ticks('2026-07-10', 'spider') };
  await run(db);
  account.old = { ...unstamped, routines: withTask('one'), dailyLogs: ticks('2026-07-10', 'spider', 'one') };
  await run(db);
  account.old = { ...unstamped, routines: withTask('two'), dailyLogs: ticks('2026-07-10', 'spider', 'one', 'two') };
  await run(db);
  const { history } = await read(db);
  expect(history.flatMap((v) => v.routine.tasks.map((t) => t.title)).sort()).toEqual(['Title one', 'Title two']);
  const update = vi.spyOn(db, 'update');
  expect(await run(db)).toEqual({ marks: 0, changed: 0 });
  expect(update).not.toHaveBeenCalled();
});

it('takes a day listed ahead of its date once it comes, from a document with no stamp', async () => {
  const unstamped: Record<string, unknown> = { ...doc, dailyLogs: { ...ticks('2026-07-10', 'spider'), ...ticks('2026-12-01', 'spider') } };
  delete unstamped.updatedAt;
  account.old = unstamped;
  await run(db);
  vi.setSystemTime(new Date(2026, 11, 1, 12));
  account.old = { ...unstamped, dailyLogs: { ...ticks('2026-07-10', 'spider'), ...ticks('2026-12-01', 'spider', 'song') } };
  await run(db);
  expect(await marks(db, '2026-12-01')).toEqual(['song', 'spider']);
});
