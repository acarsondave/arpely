import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { clock, historyView } from './history';
import type { LibraryState } from '../store/library';
import type { DayLog, Task } from '../store/model';

const task = (id: string, seconds = 60): Task => ({ id, title: id, drill: 'changes', seconds, note: '', chords: ['A', 'D'] });
const day = (date: string, marks: DayLog['marks']): DayLog => ({ date, marks });
const scored = (value: number, at = 0, unit = 'clean') => ({ at, seconds: 60, score: { text: `${value} ${unit}`, fill: 0, value, unit } });

const state = (tasks: Task[], days: DayLog[]): LibraryState => ({
  status: 'ready',
  error: null,
  routines: [{ id: 'r', name: 'Now', chords: ['A', 'D'], tasks, createdAt: 0, updatedAt: 0 }],
  active: 'r',
  days: new Map(days.map((d) => [d.date, d])),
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
});

describe('History', () => {
  const now = new Date(2026, 11, 10, 19); // Thursday

  it('lists every day back to the first, rest days included, and leaves out an empty today', () => {
    const v = historyView(state([task('a'), task('b')], [day('2026-12-07', { a: scored(20) }), day('2026-12-09', { a: scored(22), b: scored(18, 1) })]), now);
    expect(v.days.map((d) => [d.date, d.done, d.of])).toEqual([
      ['2026-12-09', 2, 2],
      ['2026-12-08', 0, 0],
      ['2026-12-07', 1, 2],
    ]);
  });

  it('compares each result with the last one in the same unit, and flags a new best only past an earlier one', () => {
    const v = historyView(state([task('a')], [day('2026-12-01', { a: scored(20) }), day('2026-12-02', { a: scored(18) }), day('2026-12-03', { a: scored(25) })]), now);
    const at = (date: string) => v.days.find((d) => d.date === date)?.results[0];
    expect(at('2026-12-01')).toMatchObject({ delta: null, best: false });
    expect(at('2026-12-02')).toMatchObject({ delta: -2, best: false });
    expect(at('2026-12-03')).toMatchObject({ delta: 7, best: true, text: '25 clean' });
  });

  it('sums minutes into eight Monday weeks ending this week', () => {
    const v = historyView(state([task('a', 600)], [day('2026-12-07', { a: { at: 0 } }), day('2026-12-10', { a: { at: 0 } }), day('2026-11-30', { a: { at: 0 } })]), now);
    expect(v.weeks).toHaveLength(8);
    expect(v.weeks.at(-1)).toMatchObject({ start: '2026-12-07', minutes: 20, now: true, month: true });
    expect(v.weeks.at(-2)).toMatchObject({ start: '2026-11-30', minutes: 10, month: false });
  });
});

describe('History edge cases', () => {
  const now = new Date(2026, 11, 10, 19);
  const result = (v: ReturnType<typeof historyView>, date: string) => v.days.find((d) => d.date === date)?.results[0];

  it('starts a fresh comparison when the unit changes, and an equal value is not a best', () => {
    const v = historyView(state([task('a')], [day('2026-12-01', { a: scored(20) }), day('2026-12-02', { a: scored(20) }), day('2026-12-03', { a: scored(9, 0, 'bpm') })]), now);
    expect(result(v, '2026-12-02')).toMatchObject({ delta: 0, best: false });
    expect(result(v, '2026-12-03')).toMatchObject({ delta: null, best: false });
  });

  it('names a result whose task was removed', () => {
    const v = historyView(state([task('a')], [day('2026-12-09', { gone: scored(5) })]), now);
    expect(result(v, '2026-12-09')?.title).toBe('Removed task');
  });

  it('shows today once ticked, and not while empty', () => {
    const ticked = historyView(state([task('a')], [day('2026-12-09', { a: scored(5) }), day('2026-12-10', { a: scored(6) })]), now);
    expect(ticked.days[0]).toMatchObject({ date: '2026-12-10', today: true });
    const empty = historyView(state([task('a')], [day('2026-12-09', { a: scored(5) })]), now);
    expect(empty.days.map((d) => d.date)).toEqual(['2026-12-09']);
  });

  it('ends the week on a Sunday now at that Sunday', () => {
    const v = historyView(state([task('a', 600)], [day('2026-12-06', { a: { at: 0 } })]), new Date(2026, 11, 6, 9));
    expect(v.weeks.at(-1)).toMatchObject({ start: '2026-11-30', minutes: 10, now: true });
  });

  it('rounds a week once from seconds, not from each day', () => {
    const v = historyView(state([task('a', 30)], [day('2026-12-07', { a: { at: 0 } }), day('2026-12-08', { a: { at: 0 } })]), now);
    expect(v.weeks.at(-1)?.minutes).toBe(1);
    expect(v.days.find((d) => d.date === '2026-12-07')?.minutes).toBe(1);
  });

  describe('across the October clock change', () => {
    beforeAll(() => vi.stubEnv('TZ', 'Europe/London'));
    afterAll(() => vi.unstubAllEnvs());
    it('keeps every week seven calendar days, Monday to Monday', () => {
      const v = historyView(state([task('a', 600)], [day('2026-10-26', { a: { at: 0 } }), day('2026-11-01', { a: { at: 0 } })]), new Date(2026, 10, 3, 12));
      expect(v.weeks.map((w) => w.start).slice(-2)).toEqual(['2026-10-26', '2026-11-02']);
      expect(v.weeks.at(-2)?.minutes).toBe(20);
    });
  });
});

describe('clock', () => {
  it('rounds the whole length so seconds never read 60', () => {
    expect([clock(119.6), clock(59.4), clock(600)]).toEqual(['2:00', '0:59', '10:00']);
  });
});
