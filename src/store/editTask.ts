import { newId, patternName, type DayLog, type DrillKind, type Routine, type RoutineVersion, type Task } from './model';

/** What the task editor and quick-add produce before the split. */
export type TaskDraft = {
  title: string;
  drill: DrillKind;
  /** Per task: each pair and each block gets this long unless the block sets its own. */
  seconds: number;
  note: string;
  pairs?: [string, string][];
  blocks?: { name: string; seconds: number }[];
  tempo?: number;
  /** The task being edited. While the drill is still its own, what the editor has no field for comes from here. */
  from?: Task;
};

/**
 * The "Saves as" rule: one exercise per task. Changes with N pairs become N tasks, a strum pattern
 * with N blocks becomes N tasks; everything else is one task. Split tasks keep the draft's title as
 * their group so lists can show them together. A strum task with its own pattern keeps it until its name
 * picks another of `patterns`, the ones there are.
 */
export function splitDraft(draft: TaskDraft, id: () => string = newId, patterns: readonly string[] = []): Task[] {
  const title = draft.title.trim();
  const note = draft.note.trim();
  const base = { drill: draft.drill, note };
  const own = draft.from?.drill === draft.drill ? draft.from : undefined;
  const ownStrum = (name: string) => {
    const now = name.toLowerCase();
    const same = own && now === patternName(own.title).toLowerCase();
    return own?.strum && (same || !patterns.some((p) => p.toLowerCase() === now)) ? { strum: own.strum } : {};
  };
  if (draft.drill === 'changes' && draft.pairs && draft.pairs.length > 0) {
    const single = draft.pairs.length === 1 && !title;
    return draft.pairs.map(([a, b]) => ({
      ...base,
      id: id(),
      title: `${a} ↔ ${b}`,
      seconds: draft.seconds,
      chords: [a, b],
      ...(own?.tempo ? { tempo: own.tempo } : {}),
      ...(title && !single ? { group: title } : {}),
    }));
  }
  if (draft.drill === 'pattern' && draft.blocks && draft.blocks.length > 1) {
    return draft.blocks.map((b) => ({
      ...base,
      id: id(),
      title: `${title} · ${b.name.trim()}`,
      seconds: b.seconds,
      group: title,
      ...(draft.tempo ? { tempo: draft.tempo } : {}),
      ...ownStrum(b.name.trim()),
    }));
  }
  const pattern = draft.drill === 'pattern';
  const only = pattern ? draft.blocks?.[0] : undefined;
  const tempo = pattern ? draft.tempo : own?.tempo;
  // Pairs taken off in the editor stay off.
  const chords = draft.drill === 'changes' && draft.pairs ? undefined : own?.chords;
  return [
    {
      ...base,
      id: id(),
      title,
      seconds: only?.seconds ?? draft.seconds,
      ...(tempo ? { tempo } : {}),
      ...(pattern && ownStrum(patternName(title))),
      ...(chords?.length ? { chords } : {}),
      ...(draft.drill !== 'changes' && own?.group ? { group: own.group } : {}),
    },
  ];
}

const chordSet = (chords: readonly string[] = []) => [...new Set(chords)].sort().join('|');

/**
 * Whether a saved task is what was practised before, so it keeps the id, and with it today's tick and its best.
 * A pair is its chords, whatever the title says: older accounts name one "Changes · G ↔ C". A new length is still
 * the same exercise: each mark has the length it was played for.
 */
const sameExercise = (a: Task, b: Task) =>
  (a.title === b.title || (a.drill === 'changes' && a.chords?.length === 2)) &&
  a.drill === b.drill &&
  a.tempo === b.tempo &&
  a.strum === b.strum &&
  chordSet(a.chords) === chordSet(b.chords);

/**
 * What the editor saves in a task's place. A new note alone changes nothing else; otherwise the first task
 * that is still the same exercise keeps the id.
 */
export function savedAs(task: Task | undefined, draft: TaskDraft, patterns: readonly string[] = []): Task[] {
  const tasks = splitDraft(draft, newId, patterns);
  if (!task) return tasks;
  const unnoted = (d: TaskDraft) => JSON.stringify({ ...d, note: '' });
  if (unnoted(draft) === unnoted(draftOf(task, ''))) return [{ ...task, note: draft.note.trim() }];
  const kept = tasks.findIndex((t) => sameExercise(task, t));
  return tasks.map((t, i) => (i === kept ? { ...t, id: task.id } : t));
}

/** Quick's remembered pick after an edit: it follows the task to its new ids. */
export const movedPick = (pick: string[], taskId: string, tasks: Task[]) => pick.flatMap((id) => (id === taskId ? tasks.map((t) => t.id) : [id]));

/** Whether a routine has a task with a mark that its last kept version lacks: past days read a replaced task's name and chords there. */
export function hasUnkept(routine: Routine, kept: Routine, days: ReadonlyMap<string, DayLog>): boolean {
  const held = new Set(kept.tasks.map((t) => t.id));
  return routine.tasks.some((t) => !held.has(t.id) && [...days.values()].some((d) => d.marks[t.id]));
}

/**
 * The versions, of these newest first, that past days read a name and chords from: each is the newest to hold
 * some marked task that no routine has any more.
 */
export function stillNeeded(versions: readonly RoutineVersion[], routines: readonly Routine[], days: ReadonlyMap<string, DayLog>): Set<string> {
  const unnamed = new Set([...days.values()].flatMap((d) => Object.keys(d.marks)));
  // Every task is taken off the list, so this can't stop at the first match.
  const names = (r: Routine) => r.tasks.filter((t) => unnamed.delete(t.id)).length > 0;
  routines.forEach(names);
  return new Set(versions.filter((v) => names(v.routine)).map((v) => v.id));
}

/**
 * A task on other chords (Edit chords). Scores are looked up by task id, so different chords make a new
 * task: its best starts again, and past days stay with the old one. The same chords in another order are
 * the same exercise. A title that names the old pair names the new one.
 */
export function withChords(task: Task, chords: string[], id: () => string = newId): Task {
  const [a, b] = task.chords ?? [];
  const pair = task.drill === 'changes' && a && b && chords.length === 2;
  const title = pair ? [`${a} ↔ ${b}`, `${b} ↔ ${a}`].reduce((t, old) => (t.endsWith(old) ? t.slice(0, -old.length) + chords.join(' ↔ ') : t), task.title) : task.title;
  return { ...task, id: chordSet(chords) === chordSet(task.chords) ? task.id : id(), title, chords };
}

/** The draft an existing task reopens as. A split task edits alone but keeps its group's name. */
export function draftOf(task: Task | undefined, title: string): TaskDraft {
  // Five minutes, as both designs open a new task.
  if (!task) return { title, drill: 'none', seconds: 300, note: '' };
  const base = { drill: task.drill, seconds: task.seconds, note: task.note, from: task };
  if (task.drill === 'changes' && task.chords?.length === 2) {
    const [a, b] = task.chords as [string, string];
    return { ...base, title: task.group ?? '', pairs: [[a, b]] };
  }
  if (task.drill === 'pattern') return { ...base, title: task.title, tempo: task.tempo, blocks: [{ name: '', seconds: task.seconds }] };
  return { ...base, title: task.title };
}
