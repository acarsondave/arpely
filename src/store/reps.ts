import type { Matching } from './prefTypes';

/** How one counted rep rang: every string, or the right chord with some missing. */
export type RepGrade = 'clean' | 'partial';

/** A run's grades as they are stored: one letter a rep, in the order played ("ccpc"). */
export const packReps = (grades: readonly RepGrade[]): string => grades.map((g) => (g === 'clean' ? 'c' : 'p')).join('');

/**
 * What a graded run keeps beside its count: the reps, and the Matching it was counted on. `topClean` is set
 * when a take this one was kept over had more clean reps, so a clean record outlives a lower count.
 */
export type RunGrades = { reps?: string; matching?: Matching; topClean?: number };

/** Only what is set, so an ungraded score stays as it was. */
export const gradesOf = ({ reps, matching, topClean }: RunGrades): RunGrades => ({ ...(reps && { reps, ...(matching && { matching }) }), ...(topClean && { topClean }) });

/** Clean and partial reps in a stored run; undefined for one from before grades were kept. */
export function splitReps(reps: string | undefined): { clean: number; partial: number } | undefined {
  if (!reps) return undefined;
  const clean = [...reps].filter((r) => r === 'c').length;
  return { clean, partial: reps.length - clean };
}

/** The most clean reps a kept score stands for: its own, or those of a take it was kept over. 0 when neither was graded. */
export const mostClean = ({ reps, topClean = 0 }: RunGrades) => Math.max(splitReps(reps)?.clean ?? 0, topClean);

/** `kept`, carrying the clean reps of the take it is kept over when that one had more in the same unit. */
export function keepClean<T extends RunGrades & { unit?: string }>(kept: T, over: (RunGrades & { unit?: string }) | undefined): T {
  if (!over || over.unit !== kept.unit) return kept;
  const most = mostClean(over);
  return most > mostClean(kept) ? { ...kept, topClean: most } : kept;
}

type Counted = RunGrades & { value?: number; unit?: string };
/** The better of a kept score and a new take, by count in the same unit; a tie or another unit goes to the take. */
export const betterTake = <T extends Counted>(had: T | undefined, take: T): T => (had && had.unit === take.unit && (had.value ?? 0) > (take.value ?? 0) ? keepClean(had, take) : keepClean(take, had));

/** The word after a graded count of `n`. The trainer's stored unit is 'clean', which would call its partial reps clean. */
export const unitWord = (unit: string | undefined, reps: string | undefined, n = reps?.length) => (reps && unit === 'clean' ? (n === 1 ? 'rep' : 'reps') : unit);

/** The split read aloud: "19 clean, 7 partial". */
export const repSentence = ({ clean, partial }: { clean: number; partial: number }) => (partial ? `${clean} clean, ${partial} partial` : clean === 1 ? '1 clean' : `all ${clean} clean`);
