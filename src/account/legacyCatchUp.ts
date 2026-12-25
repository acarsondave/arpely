/* What a Daily Fret document adds to an account that has moved already. Pure; legacySync.ts reads and writes. */
import type { Op } from '../store/db';
import type { DayLog, Meta, Routine, RoutineVersion } from '../store/model';
import { cursorOf, latestOf } from './legacyCursor';
import type { PracticeFile } from './practiceFile';

type Held = { routines: Record<string, unknown>; history: Record<string, unknown>; days: Record<string, unknown> };

/**
 * What a converted Daily Fret document holds that this account hasn't had yet. Pure. Days before the cursor's
 * were brought across already and are left as Arpely has them, except one the old site has only now received
 * (practised offline on another device). On the days taken, a task already marked here keeps its Arpely mark.
 * Without a cursor (moved before cursors existed) only days Arpely doesn't hold come across, so nothing removed here
 * since the first move comes back. Routines and versions are only ever added, never replaced, and a routine
 * this account has had and deleted stays deleted, though its version may be gone too. A tick on a task Arpely
 * has never seen brings the old site's current routine along as a version, so the day can name it.
 */
export function catchUp(file: PracticeFile, here: Held, cursor: Meta['legacy'] | undefined, at: number): { ops: Op[]; marks: number; cursor: Meta['legacy'] } {
  const ops: Op[] = [];
  let marks = 0;
  const marked = new Set<string>();
  const latest = latestOf(file);
  for (const [date, raw] of Object.entries(file.stores.days ?? {}).sort(([a], [b]) => a.localeCompare(b))) {
    // Ticks still arrive on the cursor's day, and on a later one that was listed ahead of its date and has now come.
    const open = date === cursor?.day || (date === latest && date > (cursor?.day ?? ''));
    // A cursor from before days were listed can't tell a late day from one removed here: it takes neither.
    if (cursor && !open && (cursor.days?.includes(date) ?? date < cursor.day)) continue;
    const theirs = raw as DayLog;
    const mine = here.days[date] as DayLog | undefined;
    if (!cursor && mine) continue;
    const today = cursor?.day === date;
    const seen = new Set(today ? cursor.ids : []);
    const add = Object.entries(theirs.marks).filter(([id]) => !seen.has(id) && !mine?.marks[id]);
    // Feedback is usually written at the end of the day, after a catch-up may already have run that day.
    const note = !mine?.note && !(today && cursor.note) ? theirs.note : undefined;
    if (add.length === 0 && !note) continue;
    const day: DayLog = { ...(mine ?? { date }), marks: { ...mine?.marks, ...Object.fromEntries(add) }, ...(note && { note }) };
    ops.push({ store: 'days', key: date, value: day });
    marks += add.length;
    for (const [id] of add) marked.add(id);
  }

  const history = Object.values(here.history) as RoutineVersion[];
  const routineIds = new Set([...Object.keys(here.routines), ...history.map((v) => v.routineId)]);
  const known = new Set([...(Object.values(here.routines) as Routine[]), ...history.map((v) => v.routine)].flatMap((r) => r.tasks.map((t) => t.id)));
  const keep = (r: Routine) => r.tasks.forEach((t) => known.add(t.id));
  for (const r of Object.values(file.stores.routines ?? {}) as Routine[]) {
    if (routineIds.has(r.id) || cursor?.routines?.includes(r.id)) continue;
    ops.push({ store: 'routines', key: r.id, value: r });
    keep(r);
  }
  for (const v of Object.values(file.stores.history ?? {}) as RoutineVersion[]) {
    if (here.history[v.id]) continue;
    ops.push({ store: 'history', key: v.id, value: v });
    keep(v.routine);
  }
  for (const r of Object.values(file.stores.routines ?? {}) as Routine[]) {
    const task = r.tasks.find((t) => marked.has(t.id) && !known.has(t.id));
    if (!task) continue;
    // The document's stamp, or the time of this read where it has none. It can repeat, so the task tells two
    // versions apart: known from here on, it can't bring another.
    const id = `daily-fret:${r.id}@${r.updatedAt}:${task.id}`;
    ops.push({ store: 'history', key: id, value: { id, routineId: r.id, reason: 'edit', at: r.updatedAt, routine: r } });
    keep(r);
  }
  return { ops, marks, cursor: cursorOf(file, at, cursor) };
}
