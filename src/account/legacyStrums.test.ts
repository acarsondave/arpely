/* Accounts moved by a build that dropped strums it couldn't write: their tasks get the pattern they had. */
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { openDb, type Db } from '../store/db';
import type { DayLog, Meta, Routine, RoutineVersion, Task } from '../store/model';
import { doc } from './legacy.fixture';
import { fromLegacy } from './legacy';
import { cursorOf } from './legacyCursor';
import { mergeSince } from './mergeRecord';
import { catchUpLegacy } from './legacySync';
import { importPractice } from './practiceFile';

const old = vi.hoisted(() => ({ data: {} as Record<string, unknown>, archive: [] as { id: string; data: Record<string, unknown> }[], archiveReads: 0 }));
vi.mock('firebase/firestore', () => ({
  doc: (_fs: unknown, ...path: string[]) => path,
  collection: () => ({}),
  getDocFromServer: async (path: string[]) => ({ exists: () => !path.includes('records'), data: () => old.data }),
  getDocsFromServer: async () => { old.archiveReads++; return { docs: old.archive.map((a) => ({ id: a.id, data: () => a.data })) }; },
}));

const six = { kind: 'strum-pattern', bpm: 110, durationSec: 120, patterns: ['68.D-D-D-D-D-D-', '68.D--UD-D--UD-', '68.D--UD-D--UDU', 'D-DU-UD-D-DU-UDU'] };
const moduleSix = { ...doc, routines: [{ id: 'r1', name: 'Module 6', tasks: [{ id: 'six', title: '6/8 Strumming', drill: six }] }] };
const run = () => catchUpLegacy({} as Parameters<typeof catchUpLegacy>[0], 'u1', async () => db, () => true);
const read = async () => (await db.get('routines', 'r1')) as Routine;

let db: Db;
beforeEach(async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  old.data = moduleSix;
  old.archive = [];
  old.archiveReads = 0;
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

it('repairs a routine deleted over there since, and the versions kept here, from the archive it reads once', async () => {
  const gone = { ...doc, routines: [] };
  old.data = gone;
  old.archive = [{ id: 'v1', data: { routineId: 'r1', archivedAt: 1_780_000_000_000, reason: 'deleted', snapshot: moduleSix.routines[0] } }];
  const routine = fromLegacy(moduleSix, []).file.stores.routines?.r1 as Routine;
  const bare = { ...routine, tasks: routine.tasks.map((t): Task => ({ id: t.id, title: t.title, drill: 'pattern', seconds: t.seconds, note: '', group: t.group })) };
  // Caught up by the older build after the routine was deleted: nothing new to bring, and its cursor says nothing of strums.
  await db.update(['routines', 'history', 'meta'], async () => ({
    ops: [
      { store: 'routines', key: 'r1', value: bare },
      { store: 'history', key: 'mine', value: { id: 'mine', routineId: 'r1', reason: 'edit', at: 1, routine: bare } },
      { store: 'meta', key: 'legacy', value: cursorOf(fromLegacy(gone, old.archive).file, doc.updatedAt) },
    ],
    result: undefined,
  }));
  expect(await run()).toEqual({ marks: 0, changed: 2 });
  const strums = (r: Routine) => r.tasks.map((t) => t.strum ?? t.drill);
  const right = ['68.DDDDDD', '68.D--UD-D--UD-', '68.D--UD-D--UDU', 'none'];
  expect(strums(await read())).toEqual(right);
  expect(strums(((await db.get('history', 'mine')) as RoutineVersion).routine)).toEqual(right);
  expect(((await db.get('meta', 'legacy')) as Meta['legacy']).strums).toBe(true);
  expect(await run()).toEqual({ marks: 0, changed: 0 });
  expect(old.archiveReads).toBe(1);
});

it('repairs again a routine gone from Daily Fret that an older build has put back without its strums', async () => {
  await moved();
  const bare = await read();
  old.data = { ...doc, routines: [], updatedAt: moduleSix.updatedAt + 5 };
  old.archive = [
    { id: 'a', data: { routineId: 'r1', archivedAt: 1, reason: 'edited', snapshot: { ...moduleSix.routines[0], tasks: [{ id: 'six', title: '6/8 Strumming', drill: { ...six, patterns: [six.patterns[2], six.patterns[1]] } }] } } },
    { id: 'b', data: { routineId: 'r1', archivedAt: 2, reason: 'deleted', snapshot: moduleSix.routines[0] } },
  ];
  await run();
  const tasks = bare.tasks.slice(0, 2).map((t) => ({ ...t, strum: undefined }));
  await db.update(['routines'], async () => ({ ops: [{ store: 'routines', key: 'r1', value: { ...bare, name: 'Mine', tasks, updatedAt: bare.updatedAt + 60_000 } }], result: undefined }));
  await run();
  const after = await read();
  expect([after.name, ...after.tasks.map((t) => t.strum)]).toEqual(['Mine', '68.DDDDDD', '68.D--UD-D--UD-']);
});

it('looks once for the pattern of a renamed task whose routine is gone, and again for one put back without its own', async () => {
  await moved((tasks) => tasks.map((t, i) => (i === 1 ? { ...t, title: 'Push' } : t)));
  const bare = await read();
  old.data = { ...doc, routines: [], updatedAt: moduleSix.updatedAt + 5 };
  old.archive = [{ id: 'a', data: { routineId: 'r1', archivedAt: 1, reason: 'deleted', snapshot: moduleSix.routines[0] } }];
  old.archiveReads = 0;
  for (let i = 0; i < 4; i++) await run();
  expect(old.archiveReads).toBe(1);
  expect((await read()).tasks.map((t) => t.strum ?? t.drill)).toEqual(['68.DDDDDD', 'pattern', '68.D--UD-D--UDU', 'none']);
  // As an older build leaves it: caught up, its cursor without the names.
  const { bare: names, ...cursor } = (await db.get('meta', 'legacy')) as Meta['legacy'];
  expect(names).toEqual(['r1/six:2/Push']);
  await db.update(['meta'], async () => ({ ops: [{ store: 'meta', key: 'legacy', value: cursor }], result: undefined }));
  for (let i = 0; i < 3; i++) await run();
  expect(old.archiveReads).toBe(2);
  const tasks = bare.tasks.map((t) => (t.id === 'six:1' ? { ...t, strum: undefined } : t));
  await db.update(['routines'], async () => ({ ops: [{ store: 'routines', key: 'r1', value: { ...(bare as Routine), tasks, updatedAt: bare.updatedAt + 60_000 } }], result: undefined }));
  await run();
  await run();
  expect(old.archiveReads).toBe(3);
  expect((await read()).tasks[0]?.strum).toBe('68.DDDDDD');
});

it('copes with a saved pattern that cannot be read', async () => {
  await moved(undefined, [null, { strum: 'D-D-D-D-' }, { name: 4, strum: 'D-D-D-D-' }] as never);
  expect((await read()).tasks[1]?.strum).toBe('68.D--UD-D--UD-');
});

it('never lets the repair win over a deletion or an edit made on another device', () => {
  const base = { id: 'r1', name: 'Module 6', updatedAt: 9_000 };
  const repaired = { ...base, tasks: ['strum'], updatedAt: 9_001 };
  const edited = { ...base, name: 'Mine', updatedAt: 5_000 }; // the other clock runs behind the stamp
  const was = JSON.stringify(base);
  expect(mergeSince('routines', repaired, undefined, was, true)).toBeUndefined();
  expect(mergeSince('routines', undefined, repaired, was, true)).toBeUndefined();
  expect(mergeSince('routines', repaired, edited, was, true)).toBe(edited);
  expect(mergeSince('routines', edited, repaired, was, true)).toBe(edited);
});
