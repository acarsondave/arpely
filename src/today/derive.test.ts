import { describe, expect, it } from 'vitest';
import { bestStreak, runsOf } from '../store/model';
import { historyOf, todayView } from './derive';
import type { LibraryState } from '../store/library';
import type { Task } from '../store/model';

const task = (id: string, seconds = 60, group?: string): Task => ({ id, title: id, drill: 'none', seconds, note: '', ...(group ? { group } : {}) });

const state = (tasks: Task[], days: [string, string[]][], extra: Partial<LibraryState> = {}): LibraryState => ({
  status: 'ready',
  error: null,
  routines: [{ id: 'r', name: 'R', chords: [], tasks, createdAt: 0, updatedAt: 0 }],
  active: 'r',
  days: new Map(days.map(([date, ids]) => [date, { date, marks: Object.fromEntries(ids.map((id) => [id, { at: 0 }])) }])),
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

describe('Today', () => {
  const now = new Date(2026, 11, 8, 19);

  it('points Start at the first open task and counts only open minutes as left', () => {
    const v = todayView(state([task('a', 120), task('b', 60), task('c', 180)], [['2026-12-08', ['a']]]), now);
    expect(v.next?.id).toBe('b');
    expect(v.secondsLeft).toBe(240);
    expect(v.secondsTotal).toBe(360);
  });

  it('takes the time spent today off the routine, not just the ticked tasks’ lengths', () => {
    const days = new Map([['2026-12-08', { date: '2026-12-08', marks: { a: { at: 0, seconds: 180 } } }]]);
    const v = todayView(state([task('a', 60), task('b', 300)], [], { days }), now);
    expect(v.secondsLeft).toBe(180);
    expect(v.secondsTotal).toBe(360);
  });

  it('never counts a done task cut short as time left', () => {
    const days = new Map([['2026-12-08', { date: '2026-12-08', marks: { a: { at: 0, seconds: 300 } } }]]);
    expect(todayView(state([task('a', 600)], [], { days }), now).secondsLeft).toBe(0);
    expect(todayView(state([task('a', 600), task('b', 60)], [], { days }), now).secondsLeft).toBe(60);
  });

  it('offers Undo on the newest tick, not the first one kept', () => {
    const at = now.getTime();
    const days = new Map([['2026-12-08', { date: '2026-12-08', marks: { a: { at: at - 5000 }, b: { at: at - 1000 }, c: { at: at - 3000 } } }]]);
    expect(todayView(state([task('a'), task('b'), task('c')], [], { days }), now).recent?.id).toBe('b');
  });

  it('keeps a task’s results to the unit it measures in now', () => {
    const scored = (date: string, value: number, unit: string) => [date, { date, marks: { a: { at: 0, score: { text: '', fill: 0, value, unit } } } }] as const;
    const days = new Map([scored('2026-12-05', 90, 'bpm'), scored('2026-12-06', 30, 'clean'), scored('2026-12-07', 20, 'clean')]);
    const h = historyOf(state([task('a')], [], { days }), 'a', now);
    expect(h?.unit).toBe('clean');
    expect(h?.best).toBe(30);
    expect(h?.rows.map((r) => r.date)).toEqual(['2026-12-06', '2026-12-07']);
  });

  it('adds up each day’s ticked minutes for the week', () => {
    const v = todayView(state([task('a', 120), task('b', 600)], [['2026-12-07', ['a', 'b']], ['2026-12-08', ['a']]]), now);
    // The week runs Monday to Sunday; 8 December 2026 is a Tuesday.
    expect(v.week.slice(0, 3)).toEqual([
      { date: '2026-12-07', minutes: 12, today: false, future: false },
      { date: '2026-12-08', minutes: 2, today: true, future: false },
      { date: '2026-12-09', minutes: 0, today: false, future: true },
    ]);
  });

  it('counts a past day at the length the task had when it was ticked', () => {
    const days = new Map([['2026-12-07', { date: '2026-12-07', marks: { a: { at: 0, seconds: 120 } } }]]);
    expect(todayView(state([task('a', 600)], [], { days }), now).week[0]?.minutes).toBe(2);
  });

  it('keeps the best run even after the current one breaks', () => {
    expect(bestStreak(new Set(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-06', '2026-12-07']))).toBe(3);
  });

  it('shows split tasks together only while they sit next to each other', () => {
    const runs = runsOf([task('a', 60, 'M6'), task('b', 60, 'M6'), task('c'), task('d', 60, 'M6')]);
    expect(runs.map((r) => [r.group, r.tasks.map((t) => t.id)])).toEqual([
      ['M6', ['a', 'b']],
      [null, ['c']],
      ['M6', ['d']],
    ]);
  });
});
