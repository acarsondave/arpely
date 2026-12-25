import { unitWord } from '../store/reps';
import { bestStreak, dateKey, streak, week, type Mark, type Routine, type Task } from '../store/model';
import { freeTask } from '../store/freeDrills';
import { activeRoutine, doneOn, practisedDays, UNDO_MS, type LibraryState } from '../store/library';

/** A task's recent measured results, oldest first, and its best ever (the inspector's "Last 5"). */
export type History = { unit: string; best: number; rows: { date: string; value: number }[] };

export function historyOf(s: LibraryState, taskId: string, now: Date): History | null {
  const today = dateKey(now);
  const all = [...s.days.values()]
    .filter((d) => d.date <= today)
    .flatMap((d) => {
      const sc = d.marks[taskId]?.score;
      return sc?.value === undefined ? [] : [{ date: d.date, value: sc.value, unit: sc.unit ?? '', reps: sc.reps }];
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  const last = all.at(-1);
  if (!last) return null;
  // A task whose drill changed measures in a new unit; older results in another unit can't share its scale.
  const rows = all.filter((r) => r.unit === last.unit);
  const best = Math.max(...rows.map((r) => r.value));
  return { unit: unitWord(last.unit, last.reps, best) ?? '', best, rows: rows.slice(-5) };
}

/** The newest tick still inside the undo window: ticking two rows in a row moves Undo to the second. */
function recentOf(marks: Record<string, Mark>, now: Date): TodayView['recent'] {
  let recent: [string, number] | null = null;
  for (const [id, m] of Object.entries(marks)) {
    if (m.at > 0 && !freeTask(id) && now.getTime() - m.at < UNDO_MS && (!recent || m.at > recent[1])) recent = [id, m.at];
  }
  return recent && { id: recent[0], until: recent[1] + UNDO_MS };
}

export type TodayView = {
  /** The task ticked within the undo window, so its row offers Undo, and when that window closes. */
  recent: { id: string; until: number } | null;
  routine: Routine | null;
  done: ReadonlySet<string>;
  /** The first task not done today: the one Start and the highlighted row point at. */
  next: Task | null;
  /** The open tasks' length, less any time a done task ran past its own; nothing once every task is done. */
  secondsLeft: number;
  secondsTotal: number;
  /** What today's drills measured, by task id: the result the done row shows in place of its detail. */
  scores: ReadonlyMap<string, { text: string; fill: number }>;
  streak: number;
  best: number;
  /** The last seven days, with the minutes practised on each. */
  week: { date: string; minutes: number; today: boolean; future: boolean }[];
  note: string;
};

export function todayView(s: LibraryState, now: Date): TodayView {
  const routine = activeRoutine(s);
  const today = dateKey(now);
  const done = doneOn(s, today);
  const tasks = routine?.tasks ?? [];
  const open = tasks.filter((t) => !done.has(t.id));
  const marks = s.days.get(today)?.marks ?? {};
  const secondsTotal = tasks.reduce((sum, t) => sum + t.seconds, 0);
  // Only open tasks are still to play: a done task taken past its length eats into them, one cut short adds nothing.
  const secondsOpen = open.reduce((sum, t) => sum + t.seconds, 0);
  const overrun = tasks.reduce((sum, t) => sum + (done.has(t.id) ? Math.max(0, (marks[t.id]?.seconds ?? t.seconds) - t.seconds) : 0), 0);
  const practised = practisedDays(s);
  // Marks carry the length they were ticked at; older ones fall back to the task's length today.
  const length = new Map(s.routines.flatMap((r) => r.tasks.map((t) => [t.id, t.seconds] as const)));
  const minutes = (date: string) => Math.round(Object.entries(s.days.get(date)?.marks ?? {}).reduce((sum, [id, m]) => sum + (m.seconds ?? length.get(id) ?? 0), 0) / 60);
  return {
    routine,
    done,
    next: open[0] ?? null,
    secondsLeft: Math.max(0, secondsOpen - overrun),
    secondsTotal,
    recent: recentOf(marks, now),
    scores: new Map(Object.entries(marks).flatMap(([id, m]) => (m.score ? [[id, m.score] as const] : []))),
    streak: streak(practised, now),
    best: bestStreak(practised),
    week: week(practised, now).map((d) => ({ date: d.date, minutes: d.done ? minutes(d.date) : 0, today: d.date === today, future: d.future })),
    note: s.days.get(today)?.note ?? '',
  };
}

/** What a row says under its title: the tempo, the note's first line, or nothing. */
export function detailOf(t: Task): string {
  if (t.tempo) return `${t.tempo} bpm`;
  return t.note.split('\n')[0] ?? '';
}

/** A group's "All": picks every task in it, or clears them when all are already picked. */
export function toggleGroup(picked: readonly string[], ids: readonly string[]): string[] {
  const all = ids.every((id) => picked.includes(id));
  return all ? picked.filter((id) => !ids.includes(id)) : [...picked, ...ids.filter((id) => !picked.includes(id))];
}
