/* Scores Daily Fret filed by tempo: strum timing, strum patterns and alternate picking. */
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { openDb, type Db } from '../store/db';
import type { DayLog, Mark, Meta } from '../store/model';
import { doc } from './legacy.fixture';
import { fromLegacy } from './legacy';
import { catchUpLegacy } from './legacySync';
import { importPractice } from './practiceFile';

const old = vi.hoisted(() => ({ data: {} as Record<string, unknown> }));
vi.mock('firebase/firestore', () => ({
  doc: (_fs: unknown, ...path: string[]) => path,
  collection: () => ({}),
  getDocFromServer: async (path: string[]) => ({ exists: () => !path.includes('records'), data: () => old.data }),
  getDocsFromServer: async () => ({ docs: [] }),
}));

const DAY = '2026-07-04';
const clicked = {
  ...doc,
  routines: [
    {
      id: 'r1',
      name: 'Module 6',
      tasks: [
        { id: 'pick', title: 'Alternate Picking', drill: { kind: 'alternate-picking', bpm: 70, durationSec: 60 } },
        { id: 'time', title: 'Strum timing', drill: { kind: 'strum-timing', durationSec: 60 } },
        { id: 'faith', title: 'Old faithful', drill: { kind: 'strum-pattern', bpm: 80, durationSec: 60, patterns: ['D-DU-UDU'] } },
      ],
    },
  ],
  dailyLogs: { [DAY]: { date: DAY, completedTaskIds: ['pick', 'time', 'faith'], drillResults: { 'pick:60': 91, 'pick:80': 74, 'timing:80': 0, 'pattern:D-DU-UDU~80': 66, 'pattern:D-D-D-D-~80': 99 } } },
};
const run = () => catchUpLegacy({} as Parameters<typeof catchUpLegacy>[0], 'u1', async () => db, () => true);
const marks = async () => ((await db.get('days', DAY)) as DayLog).marks;

let db: Db;
beforeEach(async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  old.data = clicked;
  db = await openDb('scores');
});
afterEach(() => db.close());

/** The account as the older build left it: the ticks without their scores, `change`d since. */
async function moved(change: (marks: Record<string, Mark>) => void = () => undefined) {
  const { file } = fromLegacy(clicked, []);
  const day = (file.stores.days as Record<string, DayLog>)[DAY] as DayLog;
  for (const m of Object.values(day.marks)) delete m.score;
  change(day.marks);
  await importPractice(db, file);
}

it('brings the best of the day at any tempo, the pattern’s own, and nothing for a take that wasn’t measured', () => {
  const day = (fromLegacy(clicked, []).file.stores.days as Record<string, DayLog>)[DAY] as DayLog;
  expect(Object.entries(day.marks).map(([id, m]) => [id, m.score?.text])).toEqual([['pick', '91%'], ['time', undefined], ['faith', '66%']]);
});

it('gives an account moved earlier its scores, once', async () => {
  await moved();
  await run();
  expect((await marks()).pick?.score).toMatchObject({ text: '91%', value: 91, unit: '%' });
  expect((await marks()).faith?.score?.value).toBe(66);
  expect(((await db.get('meta', 'legacy')) as Meta['legacy']).scores).toBe(true);
  // Cleared here since: it stays cleared.
  const day = (await db.get('days', DAY)) as DayLog;
  const pick: Mark = { ...(day.marks.pick as Mark) };
  delete pick.score;
  await db.update(['days'], async () => ({ ops: [{ store: 'days', key: DAY, value: { ...day, marks: { ...day.marks, pick } } }], result: undefined }));
  await run();
  expect((await marks()).pick?.score).toBeUndefined();
});

it('leaves a task played again in Arpely alone', async () => {
  const again: Mark = { at: 1_800_000_000_000, seconds: 60 };
  await moved((m) => void (m.pick = again));
  await run();
  expect((await marks()).pick).toEqual(again);
  expect((await marks()).faith?.score?.value).toBe(66);
});

it('finds a pattern Arpely writes shorter, scores every part of a split task by its own, and neither of two tasks that could both have played a take', () => {
  const six = ['68.D-D-D-D-D-D-', '68.D--UD-D--UD-'];
  const tasks = [
    { id: 'six', title: '6/8', drill: { kind: 'strum-pattern', bpm: 110, durationSec: 120, patterns: six } },
    { id: 'warm', title: 'Warm-up', drill: { kind: 'alternate-picking', durationSec: 60 } },
    { id: 'pick', title: 'Alternate Picking', drill: { kind: 'alternate-picking', durationSec: 60 } },
  ];
  const log = { date: DAY, completedTaskIds: ['six', 'warm', 'pick'], drillResults: { [`pattern:${six[0]}~110`]: 81, [`pattern:${six[1]}~110`]: 64, 'pick:70': 90 } };
  const { file } = fromLegacy({ ...doc, routines: [{ id: 'r1', name: 'Module 6', tasks }], dailyLogs: { [DAY]: log } }, []);
  const day = (file.stores.days as Record<string, DayLog>)[DAY] as DayLog;
  expect(Object.fromEntries(Object.entries(day.marks).map(([id, m]) => [id, m.score?.value]))).toEqual({ 'six:1': 81, 'six:2': 64, warm: undefined, pick: undefined });
});
