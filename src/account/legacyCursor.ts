/* How far bringing Daily Fret practice across has got, kept in the synced `meta.legacy` record. */
import { dateKey, type DayLog, type Meta } from '../store/model';
import type { PracticeFile } from './practiceFile';

type Cursor = Meta['legacy'];

/** An account with no old document: nothing was ever brought across, so all of a later one is new. */
export const NOTHING_SEEN: Cursor = { at: 0, day: '', ids: [], days: [], routines: [] };
export const sawNothing = (c: Cursor | undefined) => c?.at === 0 && !c.day && !c.routines?.length;

/** The latest date it can be anywhere: tomorrow here, as another device may be in a time zone further east. */
export function horizon(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return dateKey(d);
}
export const daysOf = (file: PracticeFile) => Object.keys(file.stores.days ?? {}).sort();
/** The old document's latest day that can be real. One past the horizon was logged under a wrong clock: it comes
    across and is listed, but as the latest it would hide what is still added to every real day before it. */
export const latestOf = (file: PracticeFile) => daysOf(file).filter((d) => d <= horizon()).at(-1);
export const routinesOf = (file: PracticeFile) => Object.keys(file.stores.routines ?? {});
export const union = (...lists: string[][]) => [...new Set(lists.flat())].sort();

/** Where an import of `file` leaves off: the old document's stamp as read, its latest day, that day's ticks,
    whether its note was there, and every day and routine seen so far. The day never moves backwards; the stamp can. */
export function cursorOf(file: PracticeFile, at: number, prev?: Cursor): Cursor {
  const day = latestOf(file);
  const days = union(prev?.days ?? [], prev?.day ? [prev.day] : [], daysOf(file));
  const routines = union(prev?.routines ?? [], routinesOf(file));
  if (!day || (prev && prev.day > day)) return { ...(prev ?? { day: '', ids: [] }), at, days, routines };
  const log = file.stores.days?.[day] as DayLog;
  const same = prev?.day === day;
  // Ticks seen on the same day before stay seen: one undone here must not come back with the next import.
  const ids = same ? [...new Set([...prev.ids, ...Object.keys(log.marks)])] : Object.keys(log.marks);
  return { at, day, ids, note: (same && prev.note === true) || Boolean(log.note), days, routines };
}
