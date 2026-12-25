import { expect, it } from 'vitest';
import type { ImportRecord } from '../store/lessonSong';
import type { Job } from './helperTypes';
import { reconcile } from './reconcile';

const here = { id: 'pc', name: 'Studio' };
const there = { id: 'laptop', name: 'Laptop' };
const record = (id: string, place: number, more: Partial<ImportRecord> = {}): ImportRecord => ({ id, link: `https://youtu.be/${id}`, place, updatedAt: 1, ...more });
const job = (id: string, state: Job['state'], more: Partial<Job> = {}): Job => ({ id, link: `https://youtu.be/${id}`, video: null, state, refusal: null, question: null, failed: null, tries: 0, again: false, workedSeconds: 0, steps: [], found: {}, ...more });
const said = (state: string, computer = here, at = 5) => ({ last: { state, computer, at } });
const ready = { choice: 'chatgpt', state: 'ready', until: null } as const;
const run = (records: ImportRecord[], jobs: Job[], ai: Parameters<typeof reconcile>[1]['ai'] = ready) => reconcile(new Map(records.map((r) => [r.id, r])), { jobs, ai }, here, 100);
const nothing = { add: [], stop: [], collect: [], letGo: [], order: null, records: [] };

it('has nothing to do once both agree', () => {
  expect(run([record('a', 1, said('running')), record('b', 2, said('queued')), record('c', 3, { ended: 'stored' })], [job('a', 'running'), job('b', 'queued')])).toEqual(nothing);
});

it('gives the helper what it doesn’t have, in order, and again after it was installed anew', () => {
  expect(run([record('b', 2, said('running')), record('a', 1)], []).add.map((x) => x.id)).toEqual(['a', 'b']);
});

it('keeps a link here until an AI is chosen', () => {
  expect(run([record('a', 1)], [], { choice: null, state: 'none', until: null })).toEqual(nothing);
});

it('leaves a lesson to the computer that took it', () => {
  expect(run([record('a', 1, said('running', there))], []).add).toEqual([]);
});

it('leaves it to that one even while working on it too, so the two don’t answer each other for ever', () => {
  const todo = run([record('a', 1, said('running', there))], [job('a', 'ready')]);
  expect(todo).toEqual({ ...nothing, collect: ['a'] });
});

it('knows its own lessons after the helper was installed again', () => {
  const old = record('a', 1, said('running', { id: 'pc-before', name: 'Studio' }));
  const todo = reconcile(new Map([['a', old]]), { jobs: [], ai: ready }, { ...here, before: ['pc-before'] }, 100);
  expect(todo.add).toEqual([{ id: 'a', link: old.link, had: true }]);
});

it('stops what was removed on any device or finished on another, and lets go of what is stored', () => {
  const todo = run(
    [record('a', 1, { ended: 'removed' }), record('b', 2, { ended: 'stored' }), record('c', 3, { ended: 'removed' }), record('d', 4, { ended: 'stored' })],
    [job('a', 'running'), job('b', 'ready'), job('c', 'ready'), job('d', 'running')],
  );
  expect(todo).toEqual({ ...nothing, stop: ['a', 'c', 'd'], letGo: ['b'] });
});

it('collects a finished lesson, and goes on asking until it is stored', () => {
  expect(run([record('a', 1, said('running'))], [job('a', 'ready')]).collect).toEqual(['a']);
  expect(run([record('a', 1, said('ready'))], [job('a', 'ready')]).collect).toEqual(['a']);
});

it('notes only a change of state or a title just found, so progress isn’t synced every second', () => {
  const video = { id: 'x', title: 'Jolene', by: 'Someone', seconds: 100 };
  const [found] = run([record('a', 1, said('queued'))], [job('a', 'queued', { video })]).records;
  expect(found).toMatchObject({ video, updatedAt: 1, last: { state: 'queued', at: 100 } });
  expect(run([record('a', 1, { ...said('running'), video })], [job('a', 'running', { video, workedSeconds: 50 })]).records).toEqual([]);
  // This computer's clock is behind the one that spoke last: its news still counts as later.
  expect(run([record('a', 1, said('queued', here, 900))], [job('a', 'running')]).records[0]?.last?.at).toBe(901);
});

it('keeps a lesson only the helper knows, last in line, undated so a removal elsewhere still stands', () => {
  expect(run([record('a', 4, said('queued'))], [job('a', 'queued'), job('z', 'running')]).records).toMatchObject([{ id: 'z', place: 5, updatedAt: 0, last: { state: 'running' } }]);
});

it('puts the waiting lessons in the library’s order, and leaves the running one alone', () => {
  const records = [record('a', 3, said('queued')), record('b', 1, said('queued')), record('r', 2, said('running'))];
  expect(run(records, [job('r', 'running'), job('a', 'queued'), job('b', 'queued')]).order).toEqual(['b', 'a']);
  expect(run(records, [job('r', 'running'), job('b', 'queued'), job('a', 'queued')]).order).toBeNull();
});
