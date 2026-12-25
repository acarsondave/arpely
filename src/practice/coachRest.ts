import { has } from '../audio/coach';
import { restAfter, type Run } from '../plan/run';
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

/** Whether the rest at `at` has cause and room to reassure: a run well short of the best, with nothing to say of how it rang. */
function consoles(plan: SessionPlan, run: Run, at: number): boolean {
  const task = plan.tasks[at - 1];
  const result = task && run.results[task.id];
  if (!task || !result?.score || result.outcome !== 'done' || result.older || result.score.best || isHalfway(plan, at)) return false;
  const ring = ringLine(result.score);
  return against(task.drill, result.score) === 'below_best' && !(ring && has(ring));
}

/**
 * What the coach says at the rest after a task: its count or record, then a tie with the best or how it rang,
 * else the session's halfway mark, reassurance after a run well short of the best, or a word about resting. A skip
 * says so first. The 8 s rest after a short task closes a task that was played through instead of resting, and has
 * no room for the halfway mark, or for anything after a skip or the general cheer.
 */
export function restLines(plan: SessionPlan, run: Run): string[] {
  const task = plan.tasks[run.at - 1];
  if (!task) return ['rest'];
  const result = run.results[task.id];
  const long = restAfter(task) >= 60;
  if (result?.outcome === 'skipped') return long ? ['skip', isHalfway(plan, run.at) ? 'halfway' : 'rest'] : ['skip'];
  const score = result?.outcome === 'done' ? result.score : undefined;
  // Praise needs something played: not a run where nothing was heard, or one that wasn't kept.
  const played = result?.outcome === 'done' && (Number(score?.value) > 0 || TIMED.has(task.drill));
  const general = long ? (isHalfway(plan, run.at) ? 'halfway' : 'rest') : played ? 'task_done' : 'rest';
  if (!score) return [general];
  const count = countLine(task.drill, score);
  // After an Again that wasn't kept, the score is an earlier take's: how that one rang, or the general cheer, is old news.
  if (result?.older) return count && count !== 'new_best' ? [count, general] : [general];
  const ring = ringLine(score);
  if (count === 'new_best') return long && ring && has(ring) ? [count, ring] : [count];
  // A tie outranks how it rang, bar a clean record, so it's never followed by a correction.
  if (against(task.drill, score) === 'matched_best' && ring !== 'best_clean') return count ? [count, 'matched_best'] : ['matched_best'];
  // Said once a session: reassurance at every rest would be a running tally of what fell short.
  const consoled = plan.tasks.slice(0, run.at - 1).some((_, i) => consoles(plan, run, i + 1));
  const then = ring && has(ring) ? ring : !consoled && consoles(plan, run, run.at) ? 'below_best' : general;
  return count ? [count, then] : [then];
}
