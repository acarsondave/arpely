import { expect, it } from 'vitest';
import { playedSeconds, type Run } from './run';
import type { Task } from '../store/model';
import { playedTime, settleTake } from './takes';

it('keeps the higher take, marked older until a later one is kept', () => {
  const task = { id: 't' } as Task;
  const take = (run: Run, value?: number) =>
    settleTake(run, task, { outcome: 'done', seconds: 60, ...(value !== undefined && { score: { value: String(value), unit: '/min' } }) });
  const first = take({ results: {} } as Run, 9);
  expect(first.results.t).toMatchObject({ score: { value: '9' } });
  expect(first.results.t?.older).toBeUndefined();
  const lower = take(first, 8);
  expect(lower.results.t).toMatchObject({ score: { value: '9' }, older: true });
  expect(take(first).results.t).toMatchObject({ score: { value: '9' }, older: true });
  const higher = take(lower, 10);
  expect(higher.results.t).toMatchObject({ score: { value: '10' } });
  expect(higher.results.t?.older).toBeUndefined();
});

it('carries the most clean reps through every Again', () => {
  const task = { id: 't' } as Task;
  const take = (run: Run, reps: string) => settleTake(run, task, { outcome: 'done', seconds: 60, score: { value: String(reps.length), unit: '/min', reps } });
  const first = take({ results: {} } as Run, 'ccppp');
  const cleaner = take(first, 'cccp');
  expect(cleaner.results.t).toMatchObject({ score: { reps: 'ccppp', topClean: 3 }, older: true });
  expect(take(cleaner, 'cppppp').results.t).toMatchObject({ score: { reps: 'cppppp', topClean: 3 } });
  expect(take(cleaner, 'cccccc').results.t?.score).not.toHaveProperty('topClean');
});

it('keeps a take that counts when Again is skipped, scored or not, and the time of both across a reload', () => {
  const task = { id: 't' } as Task;
  const take = (run: Run, outcome: 'done' | 'skipped' | 'counted', seconds: number) => settleTake(run, task, { outcome, seconds });
  const skipped = take(take({ results: {} } as unknown as Run, 'done', 60), 'skipped', 20);
  expect(skipped.results.t).toEqual({ outcome: 'done', seconds: 60, older: true, total: 60 });
  const twice = take(skipped, 'counted', 30);
  expect(twice.results.t).toEqual({ outcome: 'counted', seconds: 30, total: 90 });
  expect(playedTime(JSON.parse(JSON.stringify(twice)) as Run).of('t')).toBe(90);
  // Nothing counted yet: a skip is all there is to show.
  expect(take({ results: {} } as unknown as Run, 'skipped', 20).results.t).toMatchObject({ outcome: 'skipped', total: 0 });
  // The summary adds up the same time.
  expect(playedSeconds(twice)).toBe(90);
});

it('adds up the time of every take that counts, and none that were skipped', () => {
  const played = playedTime({ results: { t: { outcome: 'done', seconds: 60 }, s: { outcome: 'skipped', seconds: 40 } } } as unknown as Run);
  played.add('t', 'uncounted', 60);
  played.add('t', 'skipped', 15);
  expect([played.of('t'), played.of('s')]).toEqual([120, 0]);
});
