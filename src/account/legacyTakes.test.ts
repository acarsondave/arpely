/* Which task an old strum or picking score goes to. Daily Fret filed them by tempo, and never said whose they were. */
import { describe, expect, it } from 'vitest';
import type { DayLog } from '../store/model';
import { fromLegacy } from './legacy';

const DAY = '2026-11-04';
const at = (hour: number, day = 4) => new Date(2026, 10, day, hour).getTime();
type Drill = { kind: string; bpm?: number; patterns?: string[] };
type Log = { drillResults: Record<string, number>; drillRuns?: Record<string, { value: number; at?: number }[]>; taskRecords?: Record<string, object>; completedTaskIds?: string[] };
const routine = (tasks: Record<string, Drill>, id = 'r1') => ({ id, name: 'Mine', tasks: Object.entries(tasks).map(([id, drill]) => ({ id, title: id, drill: { durationSec: 60, ...drill } })) });

/** The day's scores by task, with every task ticked unless the log says otherwise. */
function scores(tasks: Record<string, Drill>, log: Log, archived: { until: number; tasks: Record<string, Drill> }[] = []) {
  const day = { date: DAY, completedTaskIds: Object.keys(tasks), ...log };
  const archive = archived.map((v, i) => ({ id: `v${i}`, data: { routineId: 'r1', archivedAt: v.until, reason: 'edited', snapshot: routine(v.tasks) } }));
  const { file } = fromLegacy({ updatedAt: at(12, 20), routines: [routine(tasks)], dailyLogs: { [DAY]: day } }, archive);
  return Object.fromEntries(Object.entries((file.stores.days?.[DAY] as DayLog).marks).map(([id, m]) => [id, m.score?.value]));
}
const measured = (hour: number) => ({ evidence: 'measured', at: at(hour) });

describe.each([
  ['strum timing', { kind: 'strum-timing' }, 'timing:'],
  ['picking', { kind: 'alternate-picking' }, 'pick:'],
  ['one strum pattern', { kind: 'strum-pattern', patterns: ['D-DU-UDU'] }, 'pattern:D-DU-UDU~'],
])('two %s tasks', (_, drill, key) => {
  const two = { slow: { ...drill, bpm: 60 }, fast: { ...drill, bpm: 100 } };

  it('get the score filed at their own tempo, in either order', () => {
    const drillResults = { [`${key}100`]: 88, [`${key}60`]: 41 };
    expect(scores(two, { drillResults })).toEqual({ slow: 41, fast: 88 });
    expect(scores({ fast: two.fast, slow: two.slow }, { drillResults })).toEqual({ slow: 41, fast: 88 });
  });

  it('leave the one that was not measured without a score', () => {
    expect(scores(two, { drillResults: { [`${key}100`]: 88 } })).toEqual({ slow: undefined, fast: 88 });
    expect(scores(two, { drillResults: { [`${key}60`]: 41 } })).toEqual({ slow: 41, fast: undefined });
  });

  it('get none from a tempo that is neither’s, or both’s', () => {
    expect(scores(two, { drillResults: { [`${key}80`]: 70 } })).toEqual({ slow: undefined, fast: undefined });
    expect(scores({ slow: two.slow, fast: { ...drill, bpm: 60 } }, { drillResults: { [`${key}60`]: 70 } })).toEqual({ slow: undefined, fast: undefined });
  });

  it('get the take their record was written with, whatever its tempo', () => {
    const log = { drillResults: { [`${key}80`]: 70 }, drillRuns: { [`${key}80`]: [{ value: 55, at: at(9) }, { value: 70, at: at(10) }] }, taskRecords: { slow: measured(10), fast: measured(9) } };
    expect(scores({ slow: { ...drill, bpm: 80 }, fast: { ...drill, bpm: 80 } }, log)).toEqual({ slow: 70, fast: 55 });
    expect(scores(two, log)).toEqual({ slow: 70, fast: 55 });
  });

  it('go by the tempo they had that day, not the one they have now', () => {
    const swapped = { slow: two.fast, fast: two.slow };
    expect(scores(swapped, { drillResults: { [`${key}100`]: 88, [`${key}60`]: 41 } }, [{ until: at(12, 10), tasks: two }])).toEqual({ slow: 41, fast: 88 });
  });
});

it('gives a task alone of its kind the day’s best, as no other could have played it', () => {
  expect(scores({ pick: { kind: 'alternate-picking', bpm: 90 }, time: { kind: 'strum-timing' } }, { drillResults: { 'pick:60': 91, 'pick:80': 74 } })).toEqual({ pick: 91, time: undefined });
});

it('gives a task ticked by hand nothing, and the other its score', () => {
  const tasks = { slow: { kind: 'alternate-picking', bpm: 60 }, fast: { kind: 'alternate-picking', bpm: 100 } };
  const log = { drillResults: { 'pick:60': 41 }, drillRuns: { 'pick:60': [{ value: 41, at: at(9) }] }, taskRecords: { slow: { stated: true, at: at(11) }, fast: measured(9) } };
  expect(scores(tasks, log)).toEqual({ slow: undefined, fast: 41 });
});

it('leaves a score out when a ticked task nobody knows any more could have played it', () => {
  const pick = { pick: { kind: 'alternate-picking', bpm: 60 } };
  expect(scores(pick, { drillResults: { 'pick:60': 41 }, completedTaskIds: ['pick', 'gone'] })).toMatchObject({ pick: undefined });
});

it('gives a strum task its own take, not a better one a song could have left before it was cleared', () => {
  const tasks = { strum: { kind: 'strum-pattern', bpm: 80, patterns: ['D-DU-UDU'] }, song: { kind: 'song' } };
  const key = 'pattern:D-DU-UDU~80';
  const log = { completedTaskIds: ['strum'], drillResults: { [key]: 83 }, drillRuns: { [key]: [{ value: 83, at: at(9) }, { value: 18, at: at(10) }] } };
  expect(scores(tasks, { ...log, taskRecords: { strum: measured(10) } })).toEqual({ strum: 18 });
  expect(scores(tasks, log)).toEqual({ strum: undefined });
});

it('never gives away a take another task’s record was written with, though that task is another drill now', () => {
  const log = { drillResults: { 'pick:90': 48, 'pick:60': 6 }, drillRuns: { 'pick:90': [{ value: 48, at: at(9) }], 'pick:60': [{ value: 6, at: at(10) }] }, taskRecords: { one: measured(9), two: measured(10) } };
  expect(scores({ one: { kind: 'song' }, two: { kind: 'alternate-picking', bpm: 60 } }, log)).toMatchObject({ two: 6 });
});

describe('where the tempo was moved while a drill ran', () => {
  it('gives a pattern its task never got to nothing', () => {
    const [one, both] = ['D-DU-UDU', 'D-D-D-D-'];
    const tasks = { a: { kind: 'strum-pattern', bpm: 80, patterns: [both] }, b: { kind: 'strum-pattern', bpm: 70, patterns: [one, both] } };
    const [first, moved, own] = [`pattern:${one}~70`, `pattern:${both}~70`, `pattern:${both}~80`];
    const log = { drillResults: { [first]: 37, [moved]: 72, [own]: 56 }, drillRuns: { [first]: [{ value: 37, at: at(8) }], [moved]: [{ value: 72, at: at(9) }], [own]: [{ value: 56, at: at(10) }] }, taskRecords: { b: measured(8), a: measured(10) } };
    expect(scores(tasks, log)).toEqual({ a: 56, 'b:1': 37, 'b:2': undefined });
  });

  it('trusts no tempo on a day with a take at one no task had', () => {
    const tasks = { slow: { kind: 'strum-timing', bpm: 60 }, fast: { kind: 'strum-timing', bpm: 100 } };
    const log = { drillResults: { 'timing:80': 30, 'timing:60': 88, 'timing:100': 56 }, drillRuns: { 'timing:80': [{ value: 30, at: at(8) }], 'timing:60': [{ value: 88, at: at(10) }], 'timing:100': [{ value: 56, at: at(11) }] }, taskRecords: { slow: measured(9), fast: measured(11) } };
    expect(scores(tasks, log)).toEqual({ slow: undefined, fast: 56 });
  });
});
