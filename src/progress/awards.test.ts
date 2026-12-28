import { describe, expect, it } from 'vitest';
import { awardsView, levelStart } from './awards';
import type { LibraryState } from '../store/library';
import type { DayLog, Task } from '../store/model';

const task = (id: string, chords: string[]): Task => ({ id, title: id, drill: 'changes', seconds: 60, note: '', chords });
const day = (date: string, marks: DayLog['marks']): DayLog => ({ date, marks });
const scored = (value: number, at = 0) => ({ at, seconds: 60, score: { text: `${value}`, fill: 0, value, unit: '/min' } });
const ticked = (at = 0) => ({ at, seconds: 60 });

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

describe('Awards', () => {
  const now = new Date(2026, 11, 10, 19);
  const tasks = [task('ad', ['A', 'D']), task('gc', ['G', 'C'])];

  it('levels follow 7.5·L^1.5', () => {
    expect([1, 2, 12, 13].map(levelStart)).toEqual([8, 21, 312, 352]);
  });

  it('counts measured work above ticks, pays bests and streak days, and places the level', () => {
    const v = awardsView(state(tasks, [day('2026-12-08', { ad: scored(20) }), day('2026-12-09', { ad: scored(24), gc: ticked(1) })]), now);
    expect(v.bySource).toEqual({ heard: 0, reps: 6, timed: 0, bests: 5, streak: 1, word: 1 });
    expect(v.points).toBe(13);
    expect([v.level, v.into, v.span]).toEqual([1, 5, 13]);
    expect(v.days.map((d) => [d.date, d.total])).toEqual([['2026-12-09', 10], ['2026-12-08', 3]]);
    expect(v.earned.map((a) => a.id)).toEqual(['first', 'beat']);
    expect(v.earned[1]?.proof).toMatchObject({ chip: 'A↔D', value: 24, after: '/min from 20' });
  });

  it('earns the gate on 30 a minute, with the pair as proof, and shows the closest pair before it', () => {
    const under = awardsView(state(tasks, [day('2026-12-09', { ad: scored(28) })]), now);
    expect(under.later.concat(under.inReach).find((a) => a.id === 'gate')?.near).toBe('A↔D 28 of 30');
    const past = awardsView(state(tasks, [day('2026-12-09', { gc: scored(31) })]), now);
    expect(past.earned.find((a) => a.id === 'gate')).toMatchObject({ on: '2026-12-09', proof: { chip: 'G↔C', value: 31, target: 30 } });
  });

  it('ignores future days and keeps hidden awards out of reach', () => {
    const v = awardsView(state(tasks, [day('2026-12-11', { ad: scored(40) })]), now);
    expect(v.points).toBe(0);
    expect(v.inReach.map((a) => a.id)).toEqual(['first', 'week']);
    expect(v.later.filter((a) => a.hidden).map((a) => a.id)).toEqual(['hundred', 'hour']);
  });
});
