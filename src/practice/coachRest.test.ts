import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import type { Run } from '../plan/run';
import type { SessionPlan } from '../plan/session';
import { openDb } from '../store/db';
import { Library, type LibraryState } from '../store/library';
import lines from '../../scripts/coach/lines.json';

const RING = ['all_clean', 'best_clean', 'mostly_partial'];
const recorded = new Set<string>();
vi.mock('../audio/coach', () => ({ has: (key: string) => recorded.has(key) }));
const { isBestClean, restLines } = await import('./coachRest');

type Score = NonNullable<Run['results'][string]['score']>;
const after = (score: Partial<Score>, drill = 'changes', result: object = {}, seconds = 60) =>
  restLines({ tasks: [{ id: 't', drill, seconds }] } as unknown as SessionPlan, { at: 1, results: { t: { outcome: 'done', ...result, score: { value: '6', unit: '/min', ...score } } } } as unknown as Run);

describe('the rest after a graded run', () => {
  it('says how it rang in place of the rest line, after the count', () => {
    for (const key of [...RING, 'take_count-6', 'best_count-6']) recorded.add(key);
    expect(after({ reps: 'cccccc' })).toEqual(['take_count-6', 'all_clean']);
    expect(after({ reps: 'cpcccc', bestClean: true })).toEqual(['take_count-6', 'best_clean']);
    expect(after({ reps: 'cppppc' })).toEqual(['take_count-6', 'mostly_partial']);
    expect(after({ reps: 'cppppc' }, 'trainer')).toEqual(['mostly_partial']);
    expect(after({ reps: 'cccppp' })).toEqual(['take_count-6', 'rest']);
  });

  it('never follows a new best with a correction or the same record twice', () => {
    expect(after({ reps: 'cppppc', best: true })).toEqual(['best_count-6', 'rest']);
    expect(after({ reps: 'cccccc', best: true, bestClean: true })).toEqual(['best_count-6', 'all_clean']);
    expect(after({ reps: 'cccccc', best: true, bestClean: true }, 'trainer')).toEqual(['new_best', 'all_clean']);
  });

  it('cheers a best in any drill, and one at a count the voice never recorded', () => {
    expect(after({ value: '80', unit: '%', best: true }, 'timing')).toEqual(['new_best']);
    expect(after({ value: '180', best: true })).toEqual(['new_best']);
    expect(after({ value: '80', unit: '%' }, 'timing')).toEqual(['rest']);
    // Not after a weaker Again, and alone in a rest of 8 s.
    expect(after({ value: '80', unit: '%', best: true }, 'timing', { older: true })).toEqual(['rest']);
    expect(after({ reps: 'cccccc', best: true }, 'trainer', {}, 45)).toEqual(['new_best']);
  });

  it('claims nothing about all clean on Strict, on a handful of reps or on an ungraded or unkept run', () => {
    expect(after({ reps: 'cccccc', matching: 'strict' })).toEqual(['take_count-6', 'rest']);
    expect(after({ reps: 'cccc' })).toEqual(['take_count-6', 'rest']);
    expect(after({})).toEqual(['take_count-6', 'rest']);
    expect(after({ reps: 'cccccc' }, 'changes', { outcome: 'uncounted' })).toEqual(['rest']);
  });

  it('needs enough clean reps for a record, and says nothing of a take Again has left behind', () => {
    expect(after({ reps: 'cpppp', bestClean: true })).toEqual(['take_count-6', 'mostly_partial']);
    expect(after({ reps: 'cccccppppppp', bestClean: true })).toEqual(['take_count-6', 'mostly_partial']);
    expect(after({ reps: 'cppppc' }, 'changes', { older: true })).toEqual(['take_count-6', 'rest']);
  });

  it('says a tie with the best, over anything but a clean record', () => {
    expect(after({ before: 6 })).toEqual(['take_count-6', 'matched_best']);
    expect(after({ reps: 'cppppc', before: 6 })).toEqual(['take_count-6', 'matched_best']);
    expect(after({ reps: 'cpcccc', before: 6, bestClean: true })).toEqual(['take_count-6', 'best_clean']);
    // Not a tie at nothing, nor one from a take Again has left behind.
    expect(after({ value: '0', before: 0 })).toEqual(['rest']);
    expect(after({ before: 6 }, 'changes', { older: true })).toEqual(['take_count-6', 'rest']);
  });

  it('measures only one-minute changes against the best', () => {
    // 100% can't be beaten, and an up-only scale holds half the notes of up and down.
    expect(after({ value: '100', unit: '%', before: 100 }, 'timing')).toEqual(['rest']);
    expect(after({ value: '8', unit: 'notes', before: 15 }, 'scales')).toEqual(['rest']);
    expect(after({ value: '60', unit: 'bpm', before: 100 }, 'spider')).toEqual(['rest']);
    // A rotation counts per minute too, over whatever ring of chords it was given.
    expect(after({ before: 9 }, 'rotation')).toEqual(['rest']);
    // Longer or shorter runs of a pair share the unit `changes`, whatever their length.
    expect(after({ unit: 'changes', before: 20 }, 'changes', {}, 120)).toEqual(['take_count-6', 'rest']);
  });

  it('reassures after a run well short of the best, never on Strict or after a correction', () => {
    expect(after({ before: 9 })).toEqual(['take_count-6', 'below_best']);
    expect(after({ before: 8 })).toEqual(['take_count-6', 'rest']);
    expect(after({ before: 9, matching: 'strict' })).toEqual(['take_count-6', 'rest']);
    expect(after({ before: 9, reps: 'cppppc' })).toEqual(['take_count-6', 'mostly_partial']);
  });

  it('reassures once a session, counting only what was said, and gives way to the halfway mark', () => {
    const short = (score: Partial<Score> = {}) => ({ outcome: 'done', score: { value: '6', unit: '/min', before: 9, ...score } });
    const said = (...results: object[]) =>
      results.map((_, i) =>
        restLines(
          { tasks: [...results, {}].map((_, t) => ({ id: `${t}`, drill: 'changes', seconds: 60 })) } as unknown as SessionPlan,
          { at: i + 1, results: Object.fromEntries(results.map((r, t) => [`${t}`, r])) } as unknown as Run,
        ).at(-1),
      );
    expect(said(short(), short())).toEqual(['below_best', 'rest']);
    expect(said(short({ reps: 'cppppc' }), short())).toEqual(['mostly_partial', 'below_best']);
    expect(said({ ...short(), older: true }, short())).toEqual(['rest', 'below_best']);
    expect(said({ outcome: 'uncounted' }, short(), short())).toEqual(['rest', 'halfway', 'below_best']);
  });

  it('closes a short task that was played, instead of calling a rest', () => {
    expect(after({ value: '80', unit: '%' }, 'timing', {}, 45)).toEqual(['task_done']);
    expect(after({ unit: 'changes' }, 'changes', {}, 45)).toEqual(['take_count-6', 'task_done']);
    // Nothing heard, or nothing kept.
    expect(after({}, 'changes', { outcome: 'uncounted' }, 45)).toEqual(['rest']);
    const unscored = (drill: string) => restLines({ tasks: [{ id: 't', drill, seconds: 45 }] } as unknown as SessionPlan, { at: 1, results: { t: { outcome: 'done', seconds: 45 } } } as unknown as Run);
    expect([unscored('timing'), unscored('song')]).toEqual([['rest'], ['task_done']]);
  });

  it('keeps the rest line for a voice without the new ones', () => {
    recorded.clear();
    expect(after({ reps: 'cccccc' })).toEqual(['rest']);
    // publish.mjs may leave these out of a voice, so each must be one the app can do without.
    expect([...lines.optional].sort()).toEqual(RING);
  });
});

it('says a skip as a skip, and marks the middle by time, once, where there is one', () => {
  const rests = (seconds: number[], result: object = { outcome: 'timed' }) =>
    seconds.slice(1).map((_, i) => restLines({ tasks: seconds.map((s, t) => ({ id: `${t}`, drill: 'changes', seconds: s })) } as unknown as SessionPlan, { at: i + 1, results: { [i]: result } } as unknown as Run).join());
  expect(rests([60, 60])).toEqual(['rest']);
  expect(rests([60, 60, 60, 60])).toEqual(['rest', 'halfway', 'rest']);
  // Three of five is past the middle, and so is any rest before one long last task.
  expect(rests([60, 60, 60, 60, 60])).toEqual(['rest', 'rest', 'rest', 'rest']);
  expect(rests([60, 60, 60, 1200])).toEqual(['rest', 'rest', 'rest']);
  expect(rests([30, 30, 30, 30])).toEqual(['rest', 'rest', 'rest']);
  expect(rests([60, 60, 60, 60], { outcome: 'skipped' })).toEqual(['skip,rest', 'skip,halfway', 'skip,rest']);
  expect(rests([30, 30], { outcome: 'skipped' })).toEqual(['skip']);
  recorded.add('take_count-6');
  expect(rests([60, 60, 60, 60], { outcome: 'done', score: { value: '6', unit: '/min' } })[1]).toBe('take_count-6,halfway');
});

it('only names situations the voices are recorded from', () => {
  for (const key of ['first_run', 'returning', 'streak_continue', 'new_best', 'matched_best', 'below_best', 'task_done', 'skip', 'halfway']) expect(lines.lines).toHaveProperty(key);
});

it('holds a clean record to every kept day, an ungraded one at its whole count, and to the take it replaces', () => {
  const days = (...reps: (string | undefined)[]) => new Map(reps.map((r, i) => [`${i}`, { date: `${i}`, marks: { t: { score: { value: 9, unit: '/min', reps: r } } } }])) as unknown as LibraryState['days'];
  expect(isBestClean(days('cp', 'ccp'), 't', '/min', 'cccp')).toBe(true);
  expect(isBestClean(days('cccpp'), 't', '/min', 'cccp')).toBe(false);
  expect(isBestClean(days(undefined), 't', '/min', 'c'.repeat(12))).toBe(false);
  // An ungraded day of 9 could have been 9 clean.
  expect(isBestClean(days('cp', undefined), 't', '/min', 'c'.repeat(9))).toBe(false);
  expect(isBestClean(days('cp', undefined), 't', '/min', 'c'.repeat(10))).toBe(true);
  expect(isBestClean(days('cp'), 't', '%', 'cccp')).toBe(false);
  expect(isBestClean(days('cp'), 't', '/min', 'cccp', { reps: 'ccccp' })).toBe(false);
  expect(isBestClean(days('cp'), 't', '/min', 'cccp', { reps: 'cccp' })).toBe(true);
  // A take that wasn't kept, earlier in this session, rang cleaner.
  expect(isBestClean(days('cp'), 't', '/min', 'cccp', { reps: 'cpppp', topClean: 4 })).toBe(false);
});

it('announces a clean record set in the day’s lower take only once', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  const db = openDb('best-clean');
  onTestFinished(async () => {
    (await db).close();
    vi.unstubAllGlobals();
  });
  const lib = new Library(() => db);
  await lib.load();
  await lib.createRoutine({ name: 'Module 6', chords: ['G', 'C'], tasks: [{ id: 't', title: 't', drill: 'changes', seconds: 60, note: '' }] });
  const run = (clean: number, partial: number) => 'c'.repeat(clean) + 'p'.repeat(partial);
  const play = async (day: number, hour: number, reps: string) => {
    const record = isBestClean(lib.get().days, 't', '/min', reps);
    await lib.markDone(['t'], { at: new Date(2026, 11, day, hour), score: { value: reps.length, unit: '/min', reps } });
    return record;
  };
  await play(7, 9, run(15, 5));
  expect(await play(7, 20, run(17, 1))).toBe(true);
  expect(lib.get().days.get('2026-12-07')?.marks.t?.score).toMatchObject({ value: 20, reps: run(15, 5), topClean: 17 });
  // A higher count the same day takes the mark and still carries the 17.
  expect(await play(7, 21, run(10, 15))).toBe(false);
  expect(lib.get().days.get('2026-12-07')?.marks.t?.score).toMatchObject({ value: 25, topClean: 17 });
  expect(await play(8, 9, run(16, 0))).toBe(false);
  expect(await play(8, 10, run(18, 0))).toBe(true);
  expect(lib.get().days.get('2026-12-08')?.marks.t?.score).not.toHaveProperty('topClean');
});
