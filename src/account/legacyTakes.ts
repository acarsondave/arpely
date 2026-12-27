/* Which task a strum or picking score from Daily Fret belongs to. Those drills filed a score by the tempo it was played
   at ("pick:70"), never by task, so with two tasks of a kind the key alone doesn't say. A score nobody can place is left out. */
import { dayOfKey } from '../store/model';

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** A Daily Fret routine as it stood until it was edited or deleted; Infinity for one still there. */
export type Stood = { routine: unknown; until: number };
/** One of its tasks that files by tempo, and when it stood so. No patterns: Daily Fret chose them. A song is strummed at its own tempo, which its task doesn't have. */
type Shape = { id: string; drill: string; song: boolean; bpm: number; patterns: string[]; from: number; until: number };
/** A score as filed, with its moment where Daily Fret kept one. */
type Take = { drill: string; pattern: string; tempo: number; value: number; at?: number };

/** The drills that file by tempo, by Daily Fret's names and by its keys. A song's strum could be drilled before it, which files as a pattern. */
const DRILL: Record<string, string> = { 'strum-timing': 'timing', 'alternate-picking': 'picking', 'strum-pattern': 'pattern', song: 'pattern' };
const FILED_AS: Record<string, string> = { timing: 'timing', pick: 'picking', pattern: 'pattern' };
/** Daily Fret's tempo where a task has none, and its fastest for picking. */
const DEFAULT_BPM = 80;
const PICK_MAX = 140;

function shapesOf(stood: readonly Stood[]): Shape[] {
  const shapes: Shape[] = [];
  const since = new Map<unknown, number>();
  for (const { routine, until } of [...stood].sort((a, b) => a.until - b.until)) {
    if (!isObj(routine)) continue;
    for (const task of list(routine.tasks)) {
      if (!isObj(task) || typeof task.id !== 'string' || !isObj(task.drill)) continue;
      const raw = task.drill;
      const drill = DRILL[String(raw.kind)];
      if (!drill) continue;
      const patterns = [...list(raw.patterns), raw.strum].filter((p): p is string => typeof p === 'string');
      shapes.push({ id: task.id, drill, song: raw.kind === 'song', bpm: num(raw.bpm) ?? DEFAULT_BPM, patterns, from: since.get(routine.id) ?? -Infinity, until });
    }
    since.set(routine.id, until);
  }
  return shapes;
}

function takesOf(day: Raw): Take[] {
  const runs = isObj(day.drillRuns) ? day.drillRuns : {};
  return Object.entries(isObj(day.drillResults) ? day.drillResults : {}).flatMap(([key, best]) => {
    const [, prefix = '', pattern = '', tempo] = /^(timing|pick|pattern):(?:(.+)~)?(\d+)$/.exec(key) ?? [];
    const drill = FILED_AS[prefix];
    if (!drill) return [];
    const kept = list(runs[key]).filter(isObj);
    // A 0 is a take that couldn't be measured.
    return (kept.length ? kept : [{ value: best, at: undefined }]).flatMap((r) => {
      const value = num(r.value);
      return value ? [{ drill, pattern, tempo: Number(tempo), value, at: num(r.at) }] : [];
    });
  });
}

/** Daily Fret files a tempo under the nearest ten. */
const filed = (bpm: number) => Math.round(bpm / 10) * 10;
const drills = (s: Shape, t: Take) => s.drill === t.drill && (s.drill !== 'pattern' || s.patterns.length === 0 || s.patterns.includes(t.pattern));
/** Whether a task, played at its own tempo, could have filed this take. */
function fits(s: Shape, t: Take): boolean {
  if (!drills(s, t)) return false;
  if (s.drill === 'picking') return t.tempo === filed(Math.min(s.bpm, PICK_MAX));
  if (s.drill === 'timing') return t.tempo === filed(s.bpm);
  // It slows a pattern whose strokes come too close together to hear: eighths from about 127, sixteenths from 63.
  if (s.bpm > 120 || s.patterns.length === 0 || s.patterns.some((p) => p.startsWith('16.'))) return t.tempo <= filed(s.bpm);
  // It rounds a pattern's tempo to an even one first: down, and up in older builds.
  return t.tempo === filed(s.bpm) || t.tempo === filed(s.bpm - 1);
}

/**
 * Reads the best score a task played on a day, by its old id and the drill (and pattern) it is here. Sure are the take its
 * record was written with, and one no other task could have played at any tempo. Only a task with neither gets one by
 * tempo: the only take filed at the tempo the task had that day, where no other task was or is known to have played. A drill's tempo
 * could be moved while it ran, so beside a sure take a better one by tempo may be another task's, and is left out.
 */
export function takeFinder(stood: readonly Stood[]) {
  const shapes = shapesOf(stood);
  const known = new Set(stood.flatMap(({ routine }) => (isObj(routine) ? list(routine.tasks).map((t) => isObj(t) && t.id) : [])));

  return (date: string, day: Raw, id: string, drill: string, isPattern: (written: string) => boolean): number | undefined => {
    const records = isObj(day.taskRecords) ? day.taskRecords : {};
    const recordOf = (task: string) => (isObj(records[task]) ? records[task] : undefined);
    const mine = recordOf(id);
    // Ticked by hand, or run with nothing heard.
    if (mine && (mine.evidence === undefined ? mine.stated === true : mine.evidence !== 'measured')) return undefined;
    // A cleared task leaves its takes behind without a record, so another's says nothing of what it played before.
    const ticked = new Set([...list(day.completedTaskIds), ...Object.keys(records)]);
    // A ticked task that no routine or version has could have been any drill.
    const stranger = [...ticked].some((t) => !known.has(t as string));
    const midnight = dayOfKey(date);
    const allDay = [midnight.getTime(), midnight.setDate(midnight.getDate() + 1)] as const;
    const takes = takesOf(day);
    const takenWith = (t: Take, task: string) => t.at !== undefined && t.at === recordOf(task)?.at;

    /** The tasks there were at a take. One ticked that day was there, whatever the versions say. */
    const thereAt = (t: Take) => {
      const [from, to] = t.at === undefined ? allDay : [t.at, t.at];
      const stoodThen = shapes.filter((s) => s.from < to && s.until >= from);
      const there = new Set(stoodThen.map((s) => s.id));
      return [...stoodThen, ...shapes.filter((s) => !there.has(s.id) && ticked.has(s.id))];
    };
    // Ticked or not: clearing a task leaves its takes behind.
    const othersAt = (t: Take) => thereAt(t).filter((s) => s.id !== id && drills(s, t));
    const claimed = (t: Take) => Object.keys(records).some((task) => task !== id && takenWith(t, task));
    const isSure = (t: Take) => takenWith(t, id) || (!stranger && !claimed(t) && othersAt(t).length === 0);
    /** Whether a task is known to have been played off its own tempo, at this take's or at one it can't be told from. */
    const strayed = (s: Shape, t: Take) => {
      if (recordOf(s.id)?.evidence !== 'measured') return false;
      const last = takes.filter((o) => o.drill === s.drill && takenWith(o, s.id));
      return last.length ? last.some((o) => o.tempo === t.tempo && o.pattern === t.pattern) : !takes.some((o) => fits(s, o));
    };
    const byTempo = (t: Take) =>
      !stranger && !claimed(t) && thereAt(t).some((s) => s.id === id && fits(s, t)) && !othersAt(t).some((s) => s.song || fits(s, t) || strayed(s, t));

    const could = takes.filter((t) => t.drill === drill && (drill !== 'pattern' || isPattern(t.pattern)));
    const sure = could.filter(isSure);
    if (sure.length) return Math.max(...sure.map((t) => t.value));
    // Its record was written with takes of its other patterns, or the tempo was moved that day: a take at a tempo no task had.
    const alike = takes.filter((t) => t.drill === drill);
    if (alike.some((t) => takenWith(t, id)) || alike.some((t) => !thereAt(t).some((s) => s.song || fits(s, t)))) return undefined;
    const [only, ...more] = could.filter(byTempo);
    return more.length ? undefined : only?.value;
  };
}
