/* Gives days an earlier conversion brought from Daily Fret the scores it left behind: those filed by tempo. Pure; legacySync.ts writes. */
import type { Op } from '../store/db';
import type { DayLog } from '../store/model';
import type { PracticeFile } from './practiceFile';

/**
 * The days here whose marks lack a score the same mark has in the old document. Only a mark still as it was brought
 * across, by its time, takes one: a task played again in Arpely is Arpely's.
 */
export function scoreRepairs(file: PracticeFile, days: Record<string, unknown>): Op[] {
  return (Object.values(file.stores.days ?? {}) as DayLog[]).flatMap((theirs) => {
    const mine = days[theirs.date] as DayLog | undefined;
    const scored = Object.entries(mine?.marks ?? {}).flatMap(([id, mark]) => {
      const { at, score } = theirs.marks[id] ?? {};
      return score && !mark.score && mark.at === at ? [[id, { ...mark, score }] as const] : [];
    });
    return scored.length ? [{ store: 'days', key: theirs.date, value: { ...mine, marks: { ...mine?.marks, ...Object.fromEntries(scored) } } } as Op] : [];
  });
}
