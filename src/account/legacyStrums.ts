/* Gives strum tasks an earlier conversion brought from Daily Fret without their pattern the pattern they had there. Pure; legacySync.ts writes. */
import type { Op } from '../store/db';
import { patternName, type Meta, type Routine, type RoutineVersion, type Task } from '../store/model';
import { isUncounted } from './legacy';
import type { PracticeFile } from './practiceFile';

/** What the conversion made of a strum task: its strum, or the note that says why it is a timer. */
const strumFrom = (t: Task) => (t.drill === 'pattern' ? t.strum : isUncounted(t.note) ? t.note.split('\n')[0] : undefined);

/**
 * The strum tasks with no pattern in routines that came from Daily Fret and are gone from there, each by what the repair
 * looks for it by. Only the archive still knows their patterns, and a device on an older build can put one back after the repair.
 */
export const lostStrums = (now: PracticeFile, cursor: Meta['legacy'], routines: Record<string, unknown>): string[] =>
  (Object.values(routines) as Routine[])
    .filter((r) => !now.stores.routines?.[r.id] && cursor.routines?.includes(r.id))
    .flatMap((r) => r.tasks.filter((t) => t.drill === 'pattern' && !t.strum).map((t) => `${r.id}/${t.id}/${t.title}`));

/**
 * The routines of this account, and the versions kept of them, whose strum tasks lack the pattern the same task has in the old document. A task
 * is found by its title, since a new length or tempo gives it a new id; one renamed since, or drilling a pattern
 * the person made under that name, is theirs and stays. The stamp moves by a millisecond: enough for sync to send
 * it, too little to win over an edit made on another device that hasn't arrived yet. A version has no stamp to move.
 */
export function strumRepairs(file: PracticeFile, here: { routines: Record<string, unknown>; history: Record<string, unknown> }, saved: readonly { name: string; strum: string }[]): Op[] {
  const current = Object.values(file.stores.routines ?? {}) as Routine[];
  // The newest version first, where several hold the task.
  const past = (Object.values(file.stores.history ?? {}) as RoutineVersion[]).sort((a, b) => b.at - a.at).map((v) => v.routine);
  const theirs = [...current, ...past].flatMap((r) =>
    r.tasks.flatMap((task) => {
      const strum = strumFrom(task);
      return strum ? [{ routine: r.id, task, strum }] : [];
    }),
  );
  if (theirs.length === 0) return [];

  const repaired = (routine: string, mine: Task): Task => {
    if (mine.drill !== 'pattern' || mine.strum) return mine;
    const same = theirs.filter((t) => t.task.title === mine.title);
    const own = saved.find((p) => p.name.trim().toLowerCase() === patternName(mine.title).toLowerCase());
    if (own && !same.some((t) => t.strum === own.strum)) return mine;
    const there = same.filter((t) => t.routine === routine);
    // Two tasks of one title and different patterns: only the id can tell them apart.
    const found = there.find((t) => t.task.id === mine.id) ?? (new Set(there.map((t) => t.strum)).size === 1 ? there[0] : undefined);
    if (!found) return mine;
    if (found.task.drill === 'pattern') return { ...mine, strum: found.strum };
    return { ...mine, drill: found.task.drill, note: [found.strum, mine.note].filter(Boolean).join('\n').slice(0, 500) };
  };

  /** The routine with its strums, or null when it lacks none. */
  const fixed = (r: Routine): Routine | null => {
    const tasks = r.tasks.map((t) => repaired(r.id, t));
    return tasks.some((t, i) => t !== r.tasks[i]) ? { ...r, tasks } : null;
  };
  const routines = (Object.values(here.routines) as Routine[]).flatMap((r) => {
    const value = fixed(r);
    return value ? [{ store: 'routines', key: r.id, value: { ...value, updatedAt: r.updatedAt + 1 } } as Op] : [];
  });
  const versions = (Object.values(here.history) as RoutineVersion[]).flatMap((v) => {
    const routine = fixed(v.routine);
    return routine ? [{ store: 'history', key: v.id, value: { ...v, routine } } as Op] : [];
  });
  return [...routines, ...versions];
}
