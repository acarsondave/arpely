import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, expect, it, vi } from 'vitest';
import { patternOf } from '../audio/pattern';

beforeEach(() => {
  // A fresh device, and a fresh copy of the patterns store (it caches its first read).
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.resetModules();
});

const load = () => import('./strumPatterns');

it('saves a new pattern, refuses a taken name or a bar of rests, and a matching task drills it', async () => {
  const { addPattern, patternProblem } = await load();
  expect(patternProblem('  ', 'D-D-D-D-')).toBe('Name it');
  expect(patternProblem('Train beat', '--------')).toBe('Add at least one strum');
  expect(patternProblem('old FAITHFUL', 'D-D-D-D-')).toMatch(/is taken/);
  await addPattern(' Train beat ', 'D-DUDUDU');
  await expect(addPattern('train BEAT', 'DUDUDUDU')).rejects.toThrow(/is taken/);

  // A fresh start reads it back, the way the drill finds it.
  vi.resetModules();
  const fresh = await load();
  const saved = await fresh.savedPatterns();
  expect(saved.map((p) => p.name)).toEqual(['Train beat']);
  expect(patternOf({ title: 'Strumming · Train beat' }, saved).strokes.join(' ')).toBe('down rest down up down up down up');
  expect(patternOf({ title: 'Train beat' }).name).toBe('Old faithful');

  await fresh.removePattern('TRAIN BEAT');
  expect(await fresh.savedPatterns()).toEqual([]);
});

it('adds to what is stored even before the list has been read, and skips unreadable records', async () => {
  const { setPref } = await import('../store/prefs');
  await setPref('strumPatterns', [
    { name: 'Train beat', strum: 'D-DUDUDU' },
    { name: 'Broken', strum: 'DUD' },
    { name: '', strum: 'DUDUDUDU' },
  ]);
  vi.resetModules();
  const { addPattern, savedPatterns } = await load();
  await addPattern('Gallop', 'D-DUD-DU');
  expect((await savedPatterns()).map((p) => p.name)).toEqual(['Train beat', 'Gallop']);
});
