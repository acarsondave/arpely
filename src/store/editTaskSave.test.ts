import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { taskIndex } from '../progress/derive';
import { openDb } from './db';
import { draftOf, savedAs, withChords } from './editTask';
import { Library, scoreHistory } from './library';
import type { Task } from './model';

const task = (id: string): Task => ({ id, title: id, drill: 'none', seconds: 60, note: '' });

beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()));
afterEach(() => vi.unstubAllGlobals());

it('starts a best again on other chords, and keeps the old pair’s days and Quick’s pick', async () => {
  const db = openDb('edit');
  const lib = new Library(() => db);
  await lib.load();
  const id = await lib.createRoutine({ name: 'Module 6', chords: ['G', 'C'], tasks: [task('y')] });
  // The pair is added, played and edited inside one edit window, so the first kept version doesn't have it.
  const old: Task = { ...task('x'), drill: 'changes', chords: ['G', 'C'] };
  await lib.addTasks(id, [old]);
  await lib.markDone(['x'], { at: new Date(2026, 11, 7, 20), score: { value: 40, unit: '/min' } });
  await lib.rememberQuick(id, ['x', 'y']);
  const next = withChords(old, ['F', 'C']);
  await lib.replaceTask(id, 'x', [next]);

  const s = lib.get();
  expect(scoreHistory(s, next.id, '/min').best).toBeUndefined();
  expect(scoreHistory(s, 'x', '/min').best).toBe(40);
  expect(taskIndex(s).get('x')?.task.chords).toEqual(['G', 'C']);
  expect(s.quick[id]).toEqual([next.id, 'y']);
  await lib.load();
  expect(lib.get().quick[id]).toEqual([next.id, 'y']);
  (await db).close();
});

it('names every past day however many edits follow, and lets go of versions no day needs', async () => {
  const db = openDb('edits');
  let now = new Date(2026, 5, 18, 20).getTime();
  const lib = new Library(
    () => db,
    () => now,
  );
  await lib.load();
  const id = await lib.createRoutine({ name: 'Module 1', tasks: [task('first'), task('last')] });
  await lib.markDone(['first']);
  await lib.deleteTask(id, 'first');
  // A day between edits, so each keeps a version of its own. Every tenth task added is played before it goes.
  for (let i = 0; i < 60; i++) {
    now += 86_400_000;
    await lib.addTasks(id, [task(`t${i}`)]);
    if (i % 10 === 0) await lib.markDone([`t${i}`]);
    now += 86_400_000;
    await lib.deleteTask(id, `t${i}`);
  }
  await lib.load();
  const s = lib.get();
  const marked = [...s.days.values()].flatMap((d) => Object.keys(d.marks));
  expect(marked).toEqual(['first', 't0', 't10', 't20', 't30', 't40', 't50']);
  expect(marked.map((m) => taskIndex(s).get(m)?.task.title)).toEqual(marked);
  // The newest 50 hold t40 and t50; the five before them each need one older version.
  expect(s.history).toHaveLength(50 + 5);
  (await db).close();
});

it('keeps a task’s best and today’s tick when only its length changes', async () => {
  const db = openDb('length');
  const lib = new Library(() => db);
  await lib.load();
  const strum: Task = { ...task('x'), drill: 'pattern', seconds: 300 };
  const id = await lib.createRoutine({ name: 'Module 6', tasks: [strum] });
  await lib.markDone(['x'], { score: { value: 92, unit: '%' } });
  await lib.replaceTask(id, 'x', savedAs(strum, { ...draftOf(strum, ''), blocks: [{ name: '', seconds: 180 }] }));
  const s = lib.get();
  expect(s.routines[0]?.tasks).toMatchObject([{ id: 'x', seconds: 180 }]);
  expect(scoreHistory(s, 'x', '%').best).toBe(92);
  expect([...s.days.values()][0]?.marks.x?.seconds).toBe(300);
  (await db).close();
});
