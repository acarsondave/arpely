import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { taskIndex } from '../progress/derive';
import { openDb } from './db';
import { withChords } from './editTask';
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
