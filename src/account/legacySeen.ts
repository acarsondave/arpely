/* Reading a Daily Fret cursor: whether anything is new, one from a wrong clock, and two devices' as one. */
import type { DayLog, Meta } from '../store/model';
import { daysOf, horizon, latestOf, routinesOf, union } from './legacyCursor';
import type { PracticeFile } from './practiceFile';

type Cursor = Meta['legacy'];

/**
 * Nothing new since the cursor: the same stamp, and no day it hasn't seen. A device that was offline uploads
 * under the stamp of when it was used, so the old document's stamp can go back while a day is added, and
 * return to one already seen. A cursor without its days or routines listed is read once more, to list them.
 * A document with no stamp (0) says nothing by it, so its latest day and routines are compared instead.
 */
export function upToDate(cursor: Cursor | undefined, at: number, file: PracticeFile): boolean {
  if (!cursor?.days || !cursor.routines || at !== cursor.at || !daysOf(file).every((d) => cursor.days?.includes(d))) return false;
  if (at) return true;
  if ((latestOf(file) ?? '') > cursor.day) return false;
  const log = file.stores.days?.[cursor.day] as DayLog | undefined;
  const ticks = Object.keys(log?.marks ?? {}).every((id) => cursor.ids.includes(id)) && (!log?.note || cursor.note === true);
  return ticks && routinesOf(file).every((id) => cursor.routines?.includes(id));
}

/**
 * A cursor left on a day that can't have come yet (a wrong clock, in an older build) goes back to the latest listed day
 * that can. What was ticked that day isn't known any more, so it is taken once more; every other listed day stays
 * seen. One without its days listed is left alone: the next read lists them, and the one after goes back.
 */
export function rewound(cursor: Cursor): Cursor {
  if (!cursor.days || cursor.day <= horizon()) return cursor;
  return { ...cursor, day: cursor.days.filter((d) => d <= horizon()).at(-1) ?? '', ids: [], note: false };
}

/** Two devices' cursors as one: whatever either has seen stays seen, so nothing cleared here is brought back. */
export function mergeCursor(one: Cursor, other: Cursor): Cursor {
  const [a, b] = [rewound(one), rewound(other)];
  const [late, early] = a.day >= b.day ? [a, b] : [b, a];
  const same = late.day === early.day;
  return {
    at: Math.max(a.at, b.at),
    day: late.day,
    ids: same ? union(a.ids, b.ids) : late.ids,
    note: late.note === true || (same && early.note === true),
    // One side without a list has seen days it can't name. The next read lists them all.
    ...(a.days && b.days && { days: union(a.days, b.days) }),
    ...((a.strums || b.strums) && { strums: true }),
    ...((a.scores || b.scores) && { scores: true }),
    ...((a.bare || b.bare) && { bare: union(a.bare ?? [], b.bare ?? []) }),
    ...((a.routines || b.routines) && { routines: union(a.routines ?? [], b.routines ?? []) }),
  };
}
