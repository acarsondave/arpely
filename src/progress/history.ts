import type { LibraryState } from '../store/library';
import { freeTask, marksOf } from '../store/freeDrills';
import { dateKey, type DrillKind, type Routine } from '../store/model';
import { routineVersions, taskIndex } from './derive';

/** The weeks chart's span: eight Monday-to-Sunday weeks ending with this one. */
const WEEKS = 8;

export type HistoryWeek = { start: string; minutes: number; now: boolean; /** The week the month changes, so its label names it. */ month: boolean };
export type HistoryResult = {
  id: string;
  title: string;
  drill: DrillKind;
  /** The measured result as the drill wrote it; null for a hand tick or a free drill, which shows its length instead. */
  text: string | null;
  /** The number behind text, shown bare where the row is too tight for its unit. */
  value: number | null;
  seconds: number;
  /** Against the task's previous result in the same unit; null when there is none to compare. */
  delta: number | null;
  best: boolean;
};
/** `done` and `of` count the routine's tasks; `results` has the free drills too, and is empty on a rest day. */
export type HistoryDay = { date: string; minutes: number; done: number; of: number; best: boolean; today: boolean; results: HistoryResult[] };
export type HistoryView = { weeks: HistoryWeek[]; /** Today back to the first practised day, newest first, rest days included. */ days: HistoryDay[] };

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** How many tasks the day was out of: the routine that holds most of its ticks (the active one on a tie). */
function outOf(ids: string[], routines: Routine[]): number {
  let of = 0;
  let overlap = 0;
  for (const r of routines) {
    const hits = r.tasks.filter((t) => ids.includes(t.id)).length;
    if (hits > overlap) [of, overlap] = [r.tasks.length, hits];
  }
  return Math.max(of, ids.length);
}

export function historyView(s: LibraryState, now: Date): HistoryView {
  const index = taskIndex(s);
  const today = dateKey(now);
  const logs = [...s.days.values()].filter((d) => d.date <= today && Object.keys(d.marks).length > 0).sort((a, b) => a.date.localeCompare(b.date));
  const versions = routineVersions(s);
  // Seconds, not the rounded minutes: a week's minutes round once, so seven 30-second days don't read 0 or 7.
  const secondsOn = new Map<string, number>();

  // Walk oldest first so each result compares with the ones before it.
  const last = new Map<string, number>();
  const top = new Map<string, number>();
  const byDate = new Map<string, HistoryDay>();
  for (const d of logs) {
    const results: HistoryResult[] = [];
    for (const [id, m] of marksOf(d).sort(([, a], [, b]) => a.at - b.at)) {
      const t = index.get(id)?.task;
      const seconds = m.seconds ?? t?.seconds ?? 0;
      const value = m.score?.value;
      const key = `${id}|${m.score?.unit ?? ''}`;
      const prev = last.get(key);
      const best = value !== undefined && top.has(key) && value > (top.get(key) ?? 0);
      if (value !== undefined) {
        last.set(key, value);
        top.set(key, Math.max(value, top.get(key) ?? value));
      }
      results.push({
        id,
        title: t?.title ?? 'Removed task',
        drill: t?.drill ?? 'none',
        text: m.score?.text ?? null,
        value: value ?? null,
        seconds,
        // Rounded so a fractional score never prints float noise.
        delta: value !== undefined && prev !== undefined ? Math.round((value - prev) * 10) / 10 : null,
        best,
      });
    }
    const ids = Object.keys(d.marks).filter((id) => !freeTask(id));
    const seconds = results.reduce((sum, r) => sum + r.seconds, 0);
    const minutes = Math.round(seconds / 60);
    secondsOn.set(d.date, seconds);
    byDate.set(d.date, { date: d.date, minutes, done: ids.length, of: outOf(ids, versions), best: results.some((r) => r.best), today: d.date === today, results });
  }

  const days: HistoryDay[] = [];
  const first = logs[0]?.date;
  if (first) {
    for (let day = now; dateKey(day) >= first; day = addDays(day, -1)) {
      const date = dateKey(day);
      const logged = byDate.get(date);
      // Today only shows once something is ticked: an empty today isn't a rest day yet.
      if (logged) days.push(logged);
      else if (date !== today) days.push({ date, minutes: 0, done: 0, of: 0, best: false, today: false, results: [] });
    }
  }

  const monday = addDays(now, -((now.getDay() + 6) % 7));
  const weeks = Array.from({ length: WEEKS }, (_, i) => {
    const start = addDays(monday, (i - WEEKS + 1) * 7);
    const keys = Array.from({ length: 7 }, (_, k) => dateKey(addDays(start, k)));
    const minutes = Math.round(keys.reduce((sum, k) => sum + (secondsOn.get(k) ?? 0), 0) / 60);
    const prevMonth = addDays(start, -7).getMonth();
    return { start: keys[0] ?? '', minutes, now: i === WEEKS - 1, month: i === 0 || start.getMonth() !== prevMonth };
  });
  return { weeks, days };
}

/** m:ss for a timed result; the whole length is rounded first so seconds never read 60. */
export const clock = (seconds: number) => {
  const t = Math.round(seconds);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
