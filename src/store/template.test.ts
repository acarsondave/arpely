import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { openDb, type Db } from './db';
import { Library } from './library';
import type { Task } from './model';

let db: Db | null = null;
const open = () => openDb('template').then((d) => (db = d));
const task = (id: string): Task => ({ id, title: id, drill: 'none', seconds: 60, note: '' });

beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()));
afterEach(() => {
  db?.close();
  vi.unstubAllGlobals();
});

it('fills an empty routine from a template, keeps its own chords, and never overwrites tasks', async () => {
  let shared: Promise<Db> | null = null;
  const opener = () => (shared ??= open());
  const lib = new Library(opener);
  await lib.load();
  const bare = await lib.createRoutine({ name: 'Bare' });
  const own = await lib.createRoutine({ name: 'Own', chords: ['Em', 'G'] });
  await lib.fillFromTemplate(bare, [task('a'), task('b')], ['A', 'D']);
  await lib.fillFromTemplate(own, [task('c')], ['A', 'D']);
  await expect(lib.fillFromTemplate(own, [task('d')], ['A', 'D'])).rejects.toThrow('empty routine');
  const again = new Library(opener);
  await again.load();
  const byName = Object.fromEntries(again.get().routines.map((r) => [r.name, r]));
  expect(byName.Bare).toMatchObject({ chords: ['A', 'D'], tasks: [{ id: 'a' }, { id: 'b' }] });
  expect(byName.Own).toMatchObject({ chords: ['Em', 'G'], tasks: [{ id: 'c' }] });
});
