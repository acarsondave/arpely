import type { Task } from '../store/model';
import { keepClean } from '../store/reps';
import { countsForToday, settle, timeOf, type Outcome, type Result, type Run } from './run';

/**
 * Settles a take, except that one that counts stays when Again is skipped, and a scored one when Again ends
 * unscored or lower: then it's marked `older`. Whichever stays carries the most clean reps of the two, and the
 * time of both.
 */
export function settleTake(run: Run, task: Task, take: Result): Run {
  const prev = run.results[task.id];
  const { score } = take;
  const total = timeOf(prev) + timeOf(take);
  if (prev?.score && !(score && (prev.score.unit !== score.unit || Number(score.value) >= Number(prev.score.value)))) {
    return settle(run, task, { ...prev, score: keepClean(prev.score, score), older: true, total });
  }
  if (prev && countsForToday(prev.outcome) && !countsForToday(take.outcome)) return settle(run, task, { ...prev, older: true, total });
  return settle(run, task, { ...take, ...(score && { score: keepClean(score, prev?.score) }), total });
}

/** Time played on each task over every take that counts, where the run keeps one take. A restored run starts from the time it had. */
export function playedTime(run: Run) {
  const time = new Map<string, number>();
  const add = (id: string, outcome: Outcome, seconds: number) => {
    if (countsForToday(outcome)) time.set(id, (time.get(id) ?? 0) + seconds);
  };
  for (const [id, r] of Object.entries(run.results)) time.set(id, timeOf(r));
  return { add, of: (id: string) => time.get(id) ?? 0 };
}
