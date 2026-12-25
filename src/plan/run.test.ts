import { describe, expect, it } from 'vitest';
import type { Task } from '../store/model';
import { runsOf } from '../store/model';
import { advance, countsForToday, nameAt, newRun, railOf, railView, restAfter, rowOf, settle, stepAt } from './run';
import type { SessionPlan } from './session';

const task = (id: string, seconds: number): Task => ({ id, title: id, drill: 'none', seconds, note: '' });
const tasks: [Task, Task, Task] = [task('a', 60), task('b', 120), task('c', 30)];
const plan: SessionPlan = { mode: 'coached', routineId: 'r', routineName: 'R', tasks, createdAt: 1 };

describe('session progress', () => {
  it('shows done behind, now at the task in hand and the rest still to come', () => {
    let run = newRun(plan);
    run = advance(settle(run, tasks[0], { outcome: 'done', seconds: 60 }));
    expect(railOf(tasks, run, false).map((s) => s.state)).toEqual(['done', 'now', 'todo']);
  });

  it('leaves skipped and uncounted tasks hollow on the finished rail, and fills a skipped one the player counted', () => {
    let run = newRun(plan);
    run = advance(settle(run, tasks[0], { outcome: 'skipped', seconds: 20 }));
    run = advance(settle(run, tasks[1], { outcome: 'uncounted', seconds: 120 }));
    run = advance(settle(run, tasks[2], { outcome: 'skipped', seconds: 5 }));
    expect(railOf(tasks, run, true).map((s) => s.state)).toEqual(['hollow', 'hollow', 'hollow']);
    run = settle(run, tasks[2], { outcome: 'counted', seconds: 5 });
    expect(railOf(tasks, run, true).map((s) => s.state)).toEqual(['hollow', 'hollow', 'done']);
  });

  it('draws a Quick session on its whole routine: unticked steps passed while it runs, hollow once done', () => {
    const quick: SessionPlan = { ...plan, mode: 'quick', tasks: [tasks[1]], routine: tasks };
    const rail = (run: ReturnType<typeof newRun>, finished: boolean) => {
      const v = railView(quick, run);
      return railOf(v.tasks, v.run, finished, v.left).map((s) => s.state);
    };
    expect(rail(newRun(quick), false)).toEqual(['done', 'now', 'todo']);
    const run = advance(settle(newRun(quick), tasks[1], { outcome: 'done', seconds: 120 }));
    expect(rail(run, true)).toEqual(['hollow', 'done', 'hollow']);
  });

  it('counts minutes for everything but a skip, and marks a timer-only run as ran without a score', () => {
    expect(countsForToday('skipped')).toBe(false);
    expect(['done', 'counted', 'uncounted'].every((o) => countsForToday(o as 'done'))).toBe(true);
    expect(rowOf({ outcome: 'uncounted', seconds: 60 })).toBe('withheld');
    expect(rowOf(undefined)).toBe('skipped');
    expect(rowOf({ outcome: 'skipped', seconds: 0 })).toBe('skipped');
  });

  it('marks a heard, scored run done and a run on the clock alone timed', () => {
    expect(rowOf({ outcome: 'counted', seconds: 60, score: { value: '26', unit: '/min' } })).toBe('done');
    expect(rowOf({ outcome: 'done', seconds: 60 })).toBe('timed');
  });

  it('rests a minute after a minute of work and a breath after less', () => {
    expect(restAfter(tasks[0])).toBeGreaterThan(restAfter(tasks[2]));
  });
});

describe('session steps', () => {
  const t = (id: string, group?: string): Task => ({ id, title: id, drill: 'changes', seconds: 60, note: '', ...(group ? { group } : {}) });
  const tasks = [t('a'), t('b1', 'B'), t('b2', 'B'), t('b3', 'B'), t('c')];

  it('draws the tasks split from one as one step with parts', () => {
    expect(runsOf(tasks).map((s) => [s.title, s.tasks.length, s.first])).toEqual([['a', 1, 0], ['B', 3, 1], ['c', 1, 4]]);
  });

  it('names a task by its step, and the pair in hand inside a split step', () => {
    const pairs = [t('a'), { ...t('G ↔ C', 'B') }, { ...t('G ↔ D', 'B') }];
    expect(nameAt(pairs, 0)).toEqual({ step: 'a', pair: null });
    expect(nameAt(pairs, 2)).toEqual({ step: 'B', pair: 'G to D' });
  });

  it('finds the step holding a task, and the last past the end', () => {
    const steps = runsOf(tasks);
    expect([0, 1, 3, 4, 9].map((at) => stepAt(steps, at))).toEqual([0, 1, 1, 2, 2]);
  });
});
