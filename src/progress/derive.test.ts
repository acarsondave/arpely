import { describe, expect, it } from 'vitest';
import { progressView } from './derive';
import type { LibraryState } from '../store/library';
import type { DayLog, Task } from '../store/model';

const pair = (id: string, chords: string[]): Task => ({ id, title: id, drill: 'changes', seconds: 60, note: '', chords });
const day = (date: string, marks: DayLog['marks']): [string, DayLog] => [date, { date, marks }];
const clean = (value: number, seconds = 60) => ({ at: 0, seconds, score: { text: `${value} clean`, fill: 0, value, unit: 'clean' } });

const state = (tasks: Task[], days: [string, DayLog][], extra: Partial<LibraryState> = {}): LibraryState => ({
  status: 'ready',
  error: null,
  routines: [{ id: 'r', name: 'Now', chords: ['A', 'D', 'E'], tasks, createdAt: 0, updatedAt: 0 }],
  active: 'r',
  days: new Map(days),
  history: [],
  undo: null,
  onboarding: null,
  quick: {},
  quickMinutes: 2,
  footageTakes: 0,
  knownChords: null,
  jotterOffered: null,
  film: null,
  finder: null,
  playback: null,
  quiz: null, earLog: {},
  ...extra,
});

describe('Progress', () => {
  const now = new Date(2026, 11, 10, 19); // a Thursday

  it('adds up time by the length each tick recorded, and charts this week by lane', () => {
    const v = progressView(
      state([pair('ad', ['A', 'D'])], [day('2026-11-30', { ad: clean(20, 600) }), day('2026-12-08', { ad: clean(22, 1200) })]),
      now,
    );
    expect(v.since).toBe('2026-11-30');
    expect(v.seconds).toEqual({ all: 1800, month: 1200 });
    expect(v.average).toBe(15);
    expect(v.week.map((d) => d.lanes?.changes ?? null)).toEqual([null, 1200, null, null, null, null, null]);
    // Monday of the 16th column back, through Sunday of this week; Friday on is still to come.
    expect(v.heat).toHaveLength(16 * 7);
    expect(v.heat.slice(-3)).toEqual([null, null, null]);
    expect(v.heatDays).toEqual({ practised: 2, of: 11 });
  });

  it('counts days from the first practice, or the whole chart when that is older', () => {
    const days = (...on: string[]) => progressView(state([pair('ad', ['A', 'D'])], on.map((d) => day(d, { ad: clean(20) }))), now).heatDays;
    expect(days('2026-12-10')).toEqual({ practised: 1, of: 1 });
    expect(days('2026-01-05', '2026-12-10')).toEqual({ practised: 1, of: 15 * 7 + 4 });
  });

  it('keeps one changes row per pair whichever way round, and moves pairs no longer in the routine below', () => {
    const old: Task = pair('em', ['E', 'Am']);
    const v = progressView(
      state(
        [pair('ad', ['A', 'D']), pair('da', ['D', 'A'])],
        [day('2026-11-20', { em: clean(30) }), day('2026-12-01', { ad: clean(18) }), day('2026-12-09', { ad: clean(21), da: clean(24) })],
        { history: [{ id: 'h', routineId: 'old', reason: 'delete', at: 0, routine: { id: 'old', name: 'Autumn', chords: [], tasks: [old], createdAt: 0, updatedAt: 0 } }] },
      ),
      now,
    );
    expect(v.changes).toEqual([{ pair: 'A↔D', best: 24, bestOn: '2026-12-09', series: [18, 24], clean: [null, null], bestClean: null }]);
    expect(v.oldChanges).toEqual([{ pair: 'E↔Am', best: 30, routine: 'Autumn' }]);
  });

  it('counts a one-minute run in its own unit, with the clean reps of the run that made the day', () => {
    const run = (value: number, reps?: string) => ({ at: 0, seconds: 60, score: { text: `${value}/min`, fill: 1, value, unit: '/min', ...(reps && { reps }) } });
    const v = progressView(state([pair('ad', ['A', 'D']), pair('da', ['D', 'A'])], [day('2026-12-01', { ad: run(2) }), day('2026-12-09', { ad: run(4, 'ccpc'), da: run(3, 'ccc') })]), now);
    expect(v.changes).toEqual([{ pair: 'A↔D', best: 4, bestOn: '2026-12-09', series: [2, 4], clean: [null, 3], bestClean: 3 }]);
  });
});
