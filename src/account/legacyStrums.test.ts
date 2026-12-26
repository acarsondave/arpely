/* Accounts moved by a build that dropped strums it couldn't write: their tasks get the pattern they had. */
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { openDb, type Db } from '../store/db';
import type { DayLog, Routine, Task } from '../store/model';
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

const six = { kind: 'strum-pattern', bpm: 110, durationSec: 120, patterns: ['68.D-D-D-D-D-D-', '68.D--UD-D--UD-', '68.D--UD-D--UDU', 'D-DU-UD-D-DU-UDU'] };
const moduleSix = { ...doc, routines: [{ id: 'r1', name: 'Module 6', tasks: [{ id: 'six', title: '6/8 Strumming', drill: six }] }] };
const run = () => catchUpLegacy({} as Parameters<typeof catchUpLegacy>[0], 'u1', async () => db, () => true);
const read = async () => (await db.get('routines', 'r1')) as Routine;

let db: Db;
beforeEach(async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  old.data = moduleSix;
  db = await openDb('strums');
});
afterEach(() => db.close());

/** The account as the older build left it: moved, caught up, no strum on any task, only the pattern it could write saved. */
async function moved(change: (tasks: Task[]) => Task[] = (t) => t, saved = [{ name: '6/8 Strumming 1', strum: '68.DDDDDD' }]) {
  const { file } = fromLegacy(moduleSix, []);
  const routine = file.stores.routines?.r1 as Routine;
  const tasks = routine.tasks.map((t): Task => ({ id: t.id, title: t.title, drill: 'pattern', seconds: t.seconds, note: '', group: t.group, tempo: t.tempo }));
  file.stores.routines = { r1: { ...routine, tasks: change(tasks) } };
  file.stores.prefs = { strumPatterns: saved };
  await importPractice(db, file);
  await run();
}

it('gives every task its pattern once, keeping its id, its practice and its place, and says which one is only a timer', async () => {
  await moved();
  const { tasks, updatedAt } = await read();
  expect(tasks.map((t) => [t.id, t.drill, t.strum])).toEqual([
    ['six:1', 'pattern', '68.DDDDDD'],
    ['six:2', 'pattern', '68.D--UD-D--UD-'],
    ['six:3', 'pattern', '68.D--UD-D--UDU'],
    ['six:4', 'none', undefined],
  ]);
  expect(tasks[3]?.note).toBe('Timer only. Arpely can’t count this strum: D-DU-UD-D-DU-UDU');
  expect(((await db.get('days', '2026-07-02')) as DayLog).marks['six:2']).toBeDefined();
  // A later edit on another device, not here yet, still wins over the repair.
  expect(updatedAt).toBe(moduleSix.updatedAt + 1);
  expect(await run()).toEqual({ marks: 0, changed: 0 });
  expect((await read()).updatedAt).toBe(updatedAt);
});

it('follows a task given a new tempo, and leaves one renamed or drilling a pattern made here', async () => {
  const edit = (tasks: Task[]) => tasks.flatMap((t, i) => (i === 1 ? [{ ...t, id: 'new', tempo: 70, note: 'Slower' }] : i === 2 ? [{ ...t, title: 'Push' }] : i === 0 ? [t] : []));
  await moved(edit, [{ name: '6/8 Strumming 1', strum: 'D-D-D-D-' }]);
  const { tasks } = await read();
  expect(tasks.map((t) => [t.id, t.strum])).toEqual([['six:1', undefined], ['new', '68.D--UD-D--UD-'], ['six:3', undefined]]);
  expect(tasks[1]).toMatchObject({ tempo: 70, note: 'Slower' });
});
