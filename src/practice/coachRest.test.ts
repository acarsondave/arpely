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
const { isBestClean, restLines, resultLines } = await import('./coachRest');

type Score = NonNullable<Run['results'][string]['score']>;
const after = (score: Partial<Score>, drill = 'changes', result: object = {}, session: { last?: boolean; reassured?: boolean } = {}) =>
  resultLines(drill, { outcome: 'done', ...result, score: { value: '6', unit: '/min', ...score } as Score }, { last: false, reassured: false, ...session });

describe('the result of a run', () => {
  it('says how it rang after the count', () => {
    for (const key of [...RING, 'take_count-6', 'best_count-6']) recorded.add(key);
    expect(after({ reps: 'cccccc' })).toEqual(['take_count-6', 'all_clean']);
    expect(after({ reps: 'cpcccc', bestClean: true })).toEqual(['take_count-6', 'best_clean']);
    expect(after({ reps: 'cppppc' })).toEqual(['take_count-6', 'mostly_partial']);
    expect(after({ reps: 'cppppc' }, 'trainer')).toEqual(['mostly_partial']);
    expect(after({ reps: 'cccppp' })).toEqual(['take_count-6']);
  });

  it('says a new best alone, in any drill, and at a count the voice never recorded', () => {
    expect(after({ reps: 'cppppc', best: true })).toEqual(['best_count-6']);
    expect(after({ reps: 'cccccc', best: true, bestClean: true }, 'trainer')).toEqual(['new_best']);
    expect(after({ value: '80', unit: '%', best: true }, 'timing')).toEqual(['new_best']);
    expect(after({ value: '180', best: true })).toEqual(['new_best']);
  });

  it('claims nothing about all clean on Strict, on a handful of reps or on an ungraded run', () => {
    expect(after({ reps: 'cccccc', matching: 'strict' })).toEqual(['take_count-6']);
    expect(after({ reps: 'cccc' })).toEqual(['take_count-6']);
    expect(after({})).toEqual(['take_count-6']);
  });

  it('needs enough clean reps for a record', () => {
    expect(after({ reps: 'cpppp', bestClean: true })).toEqual(['take_count-6', 'mostly_partial']);
    expect(after({ reps: 'cccccppppppp', bestClean: true })).toEqual(['take_count-6', 'mostly_partial']);
  });

  it('says a tie with the best, over anything but a clean record', () => {
    expect(after({ before: 6 })).toEqual(['take_count-6', 'matched_best']);
    expect(after({ reps: 'cppppc', before: 6 })).toEqual(['take_count-6', 'matched_best']);
    expect(after({ reps: 'cpcccc', before: 6, bestClean: true })).toEqual(['take_count-6', 'best_clean']);
  });

  it('measures only one-minute changes against the best', () => {
    // 100% can't be beaten, and an up-only scale holds half the notes of up and down.
    expect(after({ value: '100', unit: '%', before: 100 }, 'timing')).toEqual(['task_done']);
    expect(after({ value: '8', unit: 'notes', before: 15 }, 'scales')).toEqual(['task_done']);
    expect(after({ value: '60', unit: 'bpm', before: 100 }, 'spider')).toEqual(['task_done']);
    // A rotation counts per minute too, over whatever ring of chords it was given.
    expect(after({ before: 9 }, 'rotation')).toEqual(['task_done']);
    // Longer or shorter runs of a pair share the unit `changes`, whatever their length.
    expect(after({ unit: 'changes', before: 20 })).toEqual(['take_count-6']);
  });

  it('reassures once a session after a run well short of the best, never on Strict or after a correction', () => {
    expect(after({ before: 9 })).toEqual(['take_count-6', 'below_best']);
    expect(after({ before: 9 }, 'changes', {}, { reassured: true })).toEqual(['take_count-6']);
    expect(after({ before: 8 })).toEqual(['take_count-6']);
    expect(after({ before: 9, matching: 'strict' })).toEqual(['take_count-6']);
    expect(after({ before: 9, reps: 'cppppc' })).toEqual(['take_count-6', 'mostly_partial']);
  });

  it('closes a task that was played, and says nothing where nothing was heard or kept', () => {
    const unscored = (drill: string, outcome: 'done' | 'counted' = 'done', last = false) => resultLines(drill, { outcome }, { last, reassured: false });
    expect([unscored('song'), unscored('song', 'counted'), unscored('timing')]).toEqual([['task_done'], ['task_done'], []]);
    expect(after({ value: '0', before: 0 })).toEqual([]);
    expect(after({ reps: 'cccccc' }, 'changes', { outcome: 'uncounted' })).toEqual([]);
    // On to the next is wrong after the last one, which the summary closes.
    expect(unscored('song', 'done', true)).toEqual([]);
    expect(after({ value: '80', unit: '%' }, 'timing', {}, { last: true })).toEqual([]);
    expect(after({}, 'changes', {}, { last: true })).toEqual(['take_count-6']);
  });

  it('answers a skip, but not on the last task', () => {
    const skipped = (last: boolean) => resultLines('song', { outcome: 'skipped' }, { last, reassured: false });
    expect([skipped(false), skipped(true)]).toEqual([['skip'], []]);
    expect(resultLines('ear', { outcome: 'skipped' }, { last: false, reassured: false })).toEqual([]);
  });

  it('keeps to the count for a voice without the newer lines', () => {
    recorded.clear();
    expect(after({ reps: 'cccccc' })).toEqual(['task_done']);
    // publish.mjs may leave these out of a voice, so each must be one the app can do without.
    expect([...lines.optional].sort()).toEqual(RING);
  });
});

it('keeps the rest to resting: a skip nothing has answered, and the middle by time, once, where there is one', () => {
  const rests = (seconds: number[], result: object = { outcome: 'done' }, answered = false) =>
    seconds.slice(1).map((_, i) => restLines({ tasks: seconds.map((s, t) => ({ id: `${t}`, drill: 'changes', seconds: s })) } as unknown as SessionPlan, { at: i + 1, results: { [i]: result } } as unknown as Run, answered).join());
  expect(rests([60, 60])).toEqual(['rest']);
  expect(rests([60, 60, 60, 60])).toEqual(['rest', 'halfway', 'rest']);
  // Three of five is past the middle, and so is any rest before one long last task.
  expect(rests([60, 60, 60, 60, 60])).toEqual(['rest', 'rest', 'rest', 'rest']);
  expect(rests([60, 60, 60, 1200])).toEqual(['rest', 'rest', 'rest']);
  // A few seconds' rest after a short task is quiet.
  expect(rests([30, 30, 30, 30])).toEqual(['', '', '']);
  expect(rests([60, 60, 60, 60], { outcome: 'skipped' })).toEqual(['skip,rest', 'skip,halfway', 'skip,rest']);
  expect(rests([30, 30], { outcome: 'skipped' })).toEqual(['skip']);
  expect(rests([60, 60], { outcome: 'skipped' }, true)).toEqual(['rest']);
  // The count was said with the result.
  recorded.add('take_count-6');
  expect(rests([60, 60], { outcome: 'done', score: { value: '6', unit: '/min', best: true } })).toEqual(['rest']);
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
