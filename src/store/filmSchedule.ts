/* When a session opens with "Film today?" (Settings → Practice video → When to film). */
import type { FilmSchedule } from './prefTypes';
import { dateKey } from './model';

/**
 * Weekly on Sunday until changed: a once-a-week clip is enough to see progress, and Sunday is the day a
 * week gets looked back on.
 */
export const DEFAULT_SCHEDULE: FilmSchedule = { mode: 'weekly', days: [false, false, false, false, false, false, true] };

/** A stored schedule read back whole: an unknown mode or a short day list falls back to the default. */
export function cleanSchedule(v: FilmSchedule): FilmSchedule {
  const mode = v?.mode === 'every' || v?.mode === 'manual' || v?.mode === 'weekly' ? v.mode : DEFAULT_SCHEDULE.mode;
  const days = Array.isArray(v?.days) && v.days.length === 7 ? v.days.map((d) => d === true) : DEFAULT_SCHEDULE.days;
  return { mode, days };
}

/** Monday-first index of `d`'s weekday, the order the day flags are stored in. */
export const weekday = (d: Date) => (d.getDay() + 6) % 7;

/**
 * Whether a session starting at `now` asks "Film today?". Never with filming off or on Manual; a "Not
 * today" answer holds for the rest of that day; Weekly asks only on its ticked days.
 */
export function asksToFilm(film: boolean, schedule: FilmSchedule, skipped: string, now: Date): boolean {
  if (!film || schedule.mode === 'manual') return false;
  if (skipped === dateKey(now)) return false;
  return schedule.mode === 'every' || schedule.days[weekday(now)] === true;
}
