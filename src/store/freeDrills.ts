import { DRILLS, type DayLog, type DrillKind, type Mark, type Task } from './model';

/*
 * Any drill's plays in the day log. Each play is its own mark, `free-<drill>-<when it started>`, beside the
 * routine's ticks: a day with one is a day practised, on an older app too, and two devices' plays add up by
 * keeping both. One shared mark would have to add seconds on merge, and a merge that runs twice would count
 * them twice. A play has no score, since it belongs to no task whose best it could move.
 */

/** The id Any drill gives the task it runs. */
export const freeTaskId = (drill: DrillKind) => `free-${drill}`;
export const freeMarkId = (drill: DrillKind, startedAt: number) => `${freeTaskId(drill)}-${startedAt}`;

/** The drill behind a mark or task id from Any drill, as a task to name it by; null for a routine's own. */
export function freeTask(id: string): Task | null {
  const kind = /^free-([a-z]+)(-\d+)?$/.exec(id)?.[1];
  const drill = DRILLS.find((d) => d.kind === kind);
  return drill ? { id: freeTaskId(drill.kind), title: drill.label, drill: drill.kind, seconds: 0, note: '' } : null;
}

/** A day's marks as the screens read them: one per task, and one per free drill with its plays added up. */
export function marksOf(d: DayLog): [string, Mark][] {
  const marks = new Map<string, Mark>();
  for (const [id, m] of Object.entries(d.marks)) {
    const key = freeTask(id)?.id ?? id;
    const had = marks.get(key);
    marks.set(key, had ? { ...m, at: Math.max(had.at, m.at), seconds: (had.seconds ?? 0) + (m.seconds ?? 0) } : m);
  }
  return [...marks];
}
