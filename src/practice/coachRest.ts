import { has } from '../audio/coach';
import { restAfter, type Outcome, type Run } from '../plan/run';
import type { SessionPlan } from '../plan/session';
import type { LibraryState } from '../store/library';
import { mostClean, splitReps, type RunGrades } from '../store/reps';

type Score = NonNullable<Run['results'][string]['score']>;

/** Fewer reps than this is too little playing to say how clean it was. */
const ENOUGH_REPS = 5;

/** Under this share of the best, a run fell well short of it. Closer than that is an ordinary day, not worth a word. */
const WELL_SHORT = 0.75;

/**
 * Whether a run has more clean reps than any kept day of its task. A day from before grades were kept could
 * have been all clean, so its whole count stands against the record; with no graded day yet there is none to
 * beat. `kept` is what stands of this session's earlier takes: one of them with more clean reps holds the record.
 */
export function isBestClean(days: LibraryState['days'], id: string, unit: string, reps: string | undefined, kept: RunGrades = {}): boolean {
  const clean = mostClean({ reps });
  const before = [...days.values()].flatMap((d) => d.marks[id]?.score ?? []).filter((s) => s.unit === unit);
  if (!before.some((s) => s.reps || s.topClean)) return false;
  return before.every((s) => clean > Math.max(mostClean(s), s.reps ? 0 : (s.value ?? 0))) && clean >= mostClean(kept);
}

/**
 * A changes task's count: a new best is celebrated, any other kept count named. A best in any other drill, or
 * at a count the voice has no recording for, still gets the general cheer.
 */
function countLine(drill: string, score: Score): string | undefined {
  const counted = drill === 'changes' && (score.unit === 'changes' || score.unit === '/min');
  const key = `${score.best ? 'best_count' : 'take_count'}-${score.value}`;
  if (counted && has(key)) return key;
  return score.best ? 'new_best' : undefined;
}

/** How a graded run rang, when that's worth a word: a record in clean reps, all clean, or mostly partial. */
function ringLine(score: Score): string | undefined {
  const split = splitReps(score.reps);
  if (!split || split.clean + split.partial < ENOUGH_REPS) return undefined;
  const noPartials = split.partial === 0;
  // With no partial reps the best count is the clean record too, so it isn't cheered twice.
  if (score.bestClean && split.clean >= ENOUGH_REPS && split.clean >= split.partial && !(score.best && noPartials)) return 'best_clean';
  // Strict counts clean reps only, so there it says nothing about the strums it turned down.
  if (noPartials) return score.matching === 'strict' ? undefined : 'all_clean';
  // Never a correction on a new best.
  return split.partial > split.clean && !score.best ? 'mostly_partial' : undefined;
}

/** The tasks on a plain timer, which finish without a score. In any other drill, no score means nothing was heard or kept. */
const TIMED = new Set<string>(['none', 'song']);

/**
 * Whether a run tied the best it was played against, or fell well short of it. Only one-minute changes: the same
 * minute each time, with no top score, and the same pair unless its chords were edited. Elsewhere the best may
 * come from another setup (a longer scale, a faster click), or be one nobody can beat. Strict turns down reps
 * that best may hold, so there short means nothing.
 */
function against(drill: string, score: Score | undefined): 'matched_best' | 'below_best' | undefined {
  const value = Number(score?.value);
  if (drill !== 'changes' || score?.unit !== '/min' || !score.before || !(value > 0)) return undefined;
  if (value === score.before) return 'matched_best';
  return value < score.before * WELL_SHORT && score.matching !== 'strict' ? 'below_best' : undefined;
}

/** Whether this rest is the session's middle, by planned time: the first at or past half, and near enough to say so. */
function isHalfway({ tasks }: SessionPlan, at: number): boolean {
  const seconds = (n: number) => tasks.slice(0, n).reduce((sum, t) => sum + t.seconds, 0) / tasks.reduce((sum, t) => sum + t.seconds, 0);
  return tasks.length >= 4 && seconds(at) >= 0.5 && seconds(at) <= 0.55 && seconds(at - 1) < 0.5;
}

/** How a take went, as its result screen shows it: its own count, not a better one from before it. */
export type Take = { outcome: Outcome; score?: Score };

/**
 * What the coach says as a drill's result comes up. A new best is said alone; any other count is followed by a tie with
 * the best or how it rang, else by reassurance after a run well short of the best, once a session (`reassured`). With
 * nothing particular to say, a task that was played gets a word to close it, and one where nothing was heard or kept
 * gets none. The `last` task has no next one to point to, and the summary closes it.
 */
export function resultLines(drill: string, { outcome, score }: Take, { last, reassured }: { last: boolean; reassured: boolean }): string[] {
  const closing = last ? [] : ['task_done'];
  // Ear training with nothing answered ends as skipped too, though nobody skipped it.
  if (outcome === 'skipped') return last || drill === 'ear' ? [] : ['skip'];
  if (outcome === 'counted' || (outcome === 'done' && !score && TIMED.has(drill))) return closing;
  if (outcome !== 'done' || !score || !(Number(score.value) > 0)) return [];
  const count = countLine(drill, score);
  if (count && score.best) return [count];
  const ring = ringLine(score);
  const stands = against(drill, score);
  // A tie outranks how it rang, bar a clean record, so it's never followed by a correction.
  const tied = stands === 'matched_best' && ring !== 'best_clean';
  const then = tied ? stands : ring && has(ring) ? ring : stands === 'below_best' && !reassured ? stands : undefined;
  const lines = [count, then].filter((l) => l !== undefined);
  return lines.length > 0 ? lines : closing;
}

/**
 * What the coach says at the rest after a task: a skip that no result screen has `answered`, then, with a minute to rest
 * in, the session's halfway mark or a word about resting. How the task went was said with its result.
 */
export function restLines(plan: SessionPlan, run: Run, answered = false): string[] {
  const task = plan.tasks[run.at - 1];
  if (!task) return [];
  const skip = run.results[task.id]?.outcome === 'skipped' && !answered ? ['skip'] : [];
  return restAfter(task) >= 60 ? [...skip, isHalfway(plan, run.at) ? 'halfway' : 'rest'] : skip;
}
