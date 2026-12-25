import { runsOf, type Task, type TaskRun } from '../store/model';
import type { RunGrades } from '../store/reps';
import { readStored, removeStored, type SessionPlan } from './session';

/**
 * How one task of a session ended. `counted` is a skipped task the player chose to count;
 * `uncounted` is a run on the timer alone (no mic), whose minutes still count but which has no score.
 */
export type Outcome = 'done' | 'counted' | 'skipped' | 'uncounted';

/** What a scored drill reports for its summary row: the number, its unit, whether it set a new best, in all or in clean reps, and the best it was played against. */
type Score = { value: string; unit?: string; best?: boolean; bestClean?: boolean; before?: number } & RunGrades;

/** No `score`: a run on the clock alone, whose row shows the time played. `older`: a later Again wasn't kept, so this isn't the run just heard. `total`: the time of every take that counts, this one included. */
export type Result = { outcome: Outcome; seconds: number; score?: Score; older?: boolean; total?: number };

/** Where a session stands: the task in hand and what each finished task did. Kept for the tab, like the plan. */
export type Run = { planAt: number; at: number; results: Record<string, Result> };

export const newRun = (plan: SessionPlan): Run => ({ planAt: plan.createdAt, at: 0, results: {} });

/** A skipped task adds nothing to today; every other ending does, the timer-only one included. */
export const countsForToday = (o: Outcome) => o !== 'skipped';

/** The time a kept result stands for: every take that counted, or its own from a run saved before `total`. */
export const timeOf = (r: Result | undefined) => (r ? (r.total ?? (countsForToday(r.outcome) ? r.seconds : 0)) : 0);

/** Records how the task in hand ended; the session moves on only when `advance` says so. */
export function settle(run: Run, task: Task, result: Result): Run {
  return { ...run, results: { ...run.results, [task.id]: result } };
}

export const advance = (run: Run): Run => ({ ...run, at: run.at + 1 });

/** The step holding task `at`; past the end, the last. */
export function stepAt(steps: readonly TaskRun[], at: number): number {
  const i = steps.findIndex((s) => at < s.first + s.tasks.length);
  return i === -1 ? steps.length - 1 : i;
}

/**
 * What the coach calls task `at`: its step's name (a split task's group), and inside a split step the
 * pair in hand, said "G to D".
 */
export function nameAt(tasks: readonly Task[], at: number): { step: string; pair: string | null } {
  const steps = runsOf(tasks);
  const step = steps[stepAt(steps, at)];
  const task = tasks[at];
  const split = !!step && step.tasks.length > 1;
  return { step: step?.title ?? task?.title ?? '', pair: split && task ? task.title.replace(/ [↔⇄] /, ' to ') : null };
}

export type Segment = { state: 'done' | 'now' | 'todo' | 'hollow' };

/**
 * Each task's state on the session rail. While running: done behind, now at the
 * task in hand. Once finished, skipped and uncounted tasks stay hollow so the rail matches the list.
 */
export function railOf(tasks: readonly Task[], run: Run, finished: boolean, left: ReadonlySet<string> = new Set()): Segment[] {
  return tasks.map((t, i) => {
    const outcome = run.results[t.id]?.outcome;
    const filled = outcome === 'done' || outcome === 'counted';
    if (finished) return { state: filled ? 'done' : 'hollow' };
    if (i < run.at) return { state: filled || left.has(t.id) ? 'done' : 'hollow' };
    return { state: i === run.at ? 'now' : 'todo' };
  });
}

/**
 * What the rail draws. A Quick session runs the coached session on the ticked tasks only, but its rail is
 * the whole routine: the steps it `left` out read as passed while it runs and hollow
 * once it's done (they have no result). `run.at` is moved onto the routine's index.
 */
export function railView(plan: Pick<SessionPlan, 'tasks' | 'routine'>, run: Run): { tasks: readonly Task[]; run: Run; left: ReadonlySet<string> } {
  const routine = plan.routine;
  if (!routine) return { tasks: plan.tasks, run, left: new Set() };
  const picked = new Set(plan.tasks.map((t) => t.id));
  const current = plan.tasks[run.at];
  const at = current ? routine.findIndex((t) => t.id === current.id) : routine.length;
  if (at < 0) return { tasks: plan.tasks, run, left: new Set() };
  return { tasks: routine, run: { ...run, at }, left: new Set(routine.filter((t) => !picked.has(t.id)).map((t) => t.id)) };
}

/** What the coach calls the task in hand, named and numbered on the rail's tasks (a Quick session's whole routine). */
export function placeIn(plan: Pick<SessionPlan, 'tasks' | 'routine'>, played: Run): { name: { step: string; pair: string | null }; step: number; steps: number; part: number; parts: number } {
  const { tasks, run } = railView(plan, played);
  const steps = runsOf(tasks);
  const i = stepAt(steps, run.at);
  const step = steps[i];
  return { name: nameAt(tasks, run.at), step: i, steps: steps.length, part: step ? run.at - step.first : 0, parts: step?.tasks.length ?? 1 };
}

export type RowKind = 'done' | 'timed' | 'withheld' | 'skipped';

/** The row's mark in the summary: heard and scored, finished on the clock alone, ran without the mic, or skipped. */
export function rowOf(result: Result | undefined): RowKind {
  const o = result?.outcome;
  if (o === 'done' || o === 'counted') return result?.score ? 'done' : 'timed';
  return o === 'uncounted' ? 'withheld' : 'skipped';
}

export const playedSeconds = (run: Run) => Object.values(run.results).reduce((s, r) => s + timeOf(r), 0);

/** Rest after a task: a full minute after a task that ran a minute or more, a breath between short ones. */
const REST_LONG = 60;
const REST_SHORT = 8;
export const restAfter = (task: Task) => (task.seconds >= 60 ? REST_LONG : REST_SHORT);

const KEY = 'arpely.run';

/** The saved run for this plan, or null when there is none or it belongs to an older plan. */
export function loadRun(plan: SessionPlan): Run | null {
  const run = readStored<Run>(KEY);
  return run?.planAt === plan.createdAt ? run : null;
}

export function saveRun(run: Run) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(run));
  } catch (err) {
    // The session still runs; only "pick up where you stopped" is lost.
    console.warn('The session position could not be saved.', err);
  }
}

export const clearRun = () => removeStored(KEY);

/** A run worth offering to resume: it moved past the first task or finished something. */
export const hasProgress = (run: Run) => run.at > 0 || Object.keys(run.results).length > 0;
