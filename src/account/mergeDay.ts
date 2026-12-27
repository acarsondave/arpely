import type { DayLog, Mark } from '../store/model';
import { keepClean } from '../store/reps';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * One day held both here (`mine`) and elsewhere (`theirs`), both changed since they last matched (`base`).
 * What only one side changed since the base is taken from that side, so a mark or note cleared there stays
 * cleared. Undefined is a side without the day, or a day left with nothing in it. Without a base (a file, a
 * first sign-in) nothing can be known as cleared, and every mark from both sides is kept. Returns `mine`
 * itself when nothing changes.
 */
export function mergeDay(mine: DayLog | undefined, theirs: DayLog | undefined, base?: DayLog): DayLog | undefined {
  const marks: Record<string, Mark> = {};
  for (const task of Object.keys({ ...theirs?.marks, ...mine?.marks })) {
    const was = base?.marks[task];
    const [a, b] = [mine?.marks[task], theirs?.marks[task]];
    // An old score added on one side gives way to whatever a person did on the other, a clear included.
    const gaveWay = scoreAdded(a, was) !== scoreAdded(b, was) && !same(a, was) && !same(b, was);
    const mark = gaveWay ? (scoreAdded(a, was) ? b : a) : pick(a, b, base, was, bothMarks);
    if (mark) marks[task] = mark;
  }
  const note = pick(mine?.note, theirs?.note, base, base?.note, (a) => a);
  const date = mine?.date ?? theirs?.date;
  if (date === undefined || (!note && Object.keys(marks).length === 0)) return undefined;
  const merged: DayLog = { ...theirs, ...mine, date, marks, note };
  if (!note) delete merged.note;
  return same(merged, mine) ? mine : merged;
}

/** Whether all that happened to a mark is that it got its old Daily Fret score (legacyScores.ts). A person's change moves its time. */
const scoreAdded = (mark: Mark | undefined, was: Mark | undefined) => !!mark?.score && !!was && !was.score && same({ ...mark, score: undefined }, was);

/** The side that changed since the base; with both changed, whichever still has a value, or `both` of them. */
function pick<T>(mine: T | undefined, theirs: T | undefined, base: DayLog | undefined, was: T | undefined, both: (mine: T, theirs: T, was: T | undefined) => T): T | undefined {
  if (base && same(theirs, was)) return mine;
  if (base && same(mine, was)) return theirs;
  return mine && theirs ? both(mine, theirs, was) : mine || theirs;
}

/** A task marked on both sides since `was`: the later mark, with the most clean reps of the two. */
function bothMarks(mine: Mark, theirs: Mark, was: Mark | undefined): Mark {
  const [win, lost] = mine.at >= theirs.at ? [mine, theirs] : [theirs, mine];
  // A score only one side changed is that side's, cleared or new: the other just carried the old one along.
  // Otherwise a later run that wasn't scored keeps the earlier score, as markDone does on one device.
  const [won, over] = [win.score, lost.score];
  const score = same(won, was?.score) ? over : same(over, was?.score) ? won : won ? keepClean(won, over) : over;
  const kept: Mark = { ...win, score };
  if (!score) delete kept.score;
  // Played on either device stays played: a later hand tick elsewhere doesn't turn it into one.
  if (!lost.hand) delete kept.hand;
  return kept;
}
