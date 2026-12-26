/* Daily Fret accounts moving into Arpely. Both apps share one Firebase project, so a Daily
   Fret person signs in here with the same email and password. Their practice lives in the old app's single
   document, `users/{uid}`, plus its `routineArchive` subcollection. The first time an account with no
   Arpely records signs in, that practice is read, turned into Arpely records and merged into this device;
   sync then uploads it as usual. This file converts; legacySync.ts reads the old document and merges. The old
   document is only ever read, so the old site keeps working. */
import { KNOWN_CHORDS } from '../store/chords';
import { dayOfKey, type DayLog, type DrillKind, type Mark, type Meta, type Routine, type RoutineVersion, type Task } from '../store/model';
import type { PracticeFile } from './practiceFile';

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, or = '') => (typeof v === 'string' ? v : or);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** Daily Fret's drill kinds, by the Arpely drill that runs the same exercise. Anything else becomes a timer. */
const KIND: Record<string, DrillKind> = {
  'one-minute-changes': 'changes',
  'chord-trainer': 'trainer',
  'chord-perfect': 'trainer',
  'chord-rotation': 'rotation',
  'chord-reinforcement': 'reinforce',
  'strum-timing': 'timing',
  'strum-pattern': 'pattern',
  'alternate-picking': 'picking',
  'note-finder': 'finder',
  'note-circle': 'circle',
  'interval-ear': 'ear',
  song: 'song',
};
const known = new Set<string>(KNOWN_CHORDS);
const chordsOf = (v: unknown) => strs(v).filter((c) => known.has(c));

/** Daily Fret wrote a task's length as minutes in text ("3", "2 mins"); its drills carry seconds. */
function secondsOf(t: Record<string, unknown>, drill: Record<string, unknown>) {
  const exact = num(drill.durationSec);
  if (exact) return Math.round(exact);
  const mins = parseFloat(str(t.duration));
  return Number.isFinite(mins) && mins > 0 ? Math.round(mins * 60) : 120;
}

/**
 * A Daily Fret strum as Arpely writes it, or null when Arpely has no bar like it (two bars, sixteenths). Its 6/8
 * bars have a slot per click, or twelve with the clicks on the even ones; twelve with nothing between clicks
 * become six. A slap (X) is heard as any strum, so it becomes the stroke the arm is on: down on a click, up between.
 */
export function strumOf(written: string): string | null {
  if (/^[DU-]{8}$/.test(written)) return written;
  if (!written.startsWith('68.')) return null;
  const body = written.slice(3);
  if (/^[DUX-]{6}$/.test(body)) return `68.${body.replace(/X/g, 'D')}`;
  if (!/^[DUX-]{12}$/.test(body)) return null;
  const slots = [...body].map((c, i) => (c !== 'X' ? c : i % 2 ? 'U' : 'D'));
  const between = slots.some((c, i) => i % 2 === 1 && c !== '-');
  return `68.${slots.filter((_, i) => between || i % 2 === 0).join('')}`;
}

const UNCOUNTED = 'Timer only. Arpely can’t count this strum: ';
/** Whether a task's note says its Daily Fret strum has no place here. */
export const isUncounted = (note: string) => note.startsWith(UNCOUNTED);

/** What a strum task gets from its pattern: the pattern, or a timer whose note spells out the one that can't be counted. */
const strumTask = (written: string, strum: string | null, note: string): Partial<Task> =>
  strum ? { strum } : { drill: 'none', note: [`${UNCOUNTED}${written}`, note].filter(Boolean).join('\n').slice(0, 500) };

type Pattern = { name: string; strum: string };
/** A Daily Fret task split into one Arpely task per pattern, by the old id its ticks and Quick picks name. */
type Splits = Map<string, Task[]>;

/** One Daily Fret task as Arpely tasks. A task drilling several strum patterns becomes one task per pattern. */
function tasksOf(raw: unknown, patterns: Pattern[], skipped: string[], splits: Splits): Task[] {
  if (!isObj(raw) || typeof raw.id !== 'string') return [];
  const drill = isObj(raw.drill) ? raw.drill : {};
  const kind = KIND[str(drill.kind)] ?? 'none';
  const groupTitle = isObj(raw.group) ? str(raw.group.title) : '';
  const base: Task = {
    id: raw.id,
    title: str(raw.title, 'Task').slice(0, 80),
    drill: kind,
    seconds: secondsOf(raw, drill),
    note: str(raw.description).slice(0, 500),
    ...(groupTitle && { group: groupTitle }),
  };
  if (kind === 'song') return [{ ...base, title: base.title.replace(/^Song:\s*/i, '') }];
  if (kind === 'changes' || kind === 'trainer' || kind === 'rotation' || kind === 'reinforce') {
    const pair = Array.isArray(drill.pairs) && isObj(drill.pairs[0]) ? chordsOf([drill.pairs[0].from, drill.pairs[0].to]) : [];
    const chords = pair.length === 2 ? pair : chordsOf(drill.chords);
    return [{ ...base, ...(chords.length && { chords }) }];
  }
  if (kind === 'pattern') {
    const tempo = num(drill.bpm);
    const written = strs(drill.patterns);
    if (written.length === 0 && typeof drill.strum === 'string') written.push(drill.strum);
    if (written.length <= 1) {
      const strum = written[0] ? strumOf(written[0]) : null;
      if (written[0] && !strum) skipped.push(`${base.title}: strum ${written[0]}`);
      if (strum) patterns.push({ name: base.title, strum });
      return [{ ...base, ...(tempo && { tempo }), ...(written[0] && strumTask(written[0], strum, base.note)) }];
    }
    // Each part carries its pattern; its title names it ("<group> · <name>").
    const each = Math.max(30, Math.round(base.seconds / written.length));
    const parts = written.map((w, i) => {
      const name = `${base.title} ${i + 1}`;
      const strum = strumOf(w);
      if (strum) patterns.push({ name, strum });
      else skipped.push(`${name}: strum ${w}`);
      return { ...base, id: `${base.id}:${i + 1}`, title: `${base.title} · ${name}`, group: base.title, seconds: each, ...(tempo && { tempo }), ...strumTask(w, strum, base.note) };
    });
    // The current routines' split wins over an archived version's (they are converted first).
    if (!splits.has(base.id)) splits.set(base.id, parts);
    return parts;
  }
  return [base];
}

function routineOf(raw: unknown, at: number, patterns: Pattern[], skipped: string[], splits: Splits): Routine | null {
  if (!isObj(raw) || typeof raw.id !== 'string' || !Array.isArray(raw.tasks)) return null;
  return {
    id: raw.id,
    name: str(raw.name, 'Routine').slice(0, 60),
    chords: chordsOf(raw.chords),
    tasks: raw.tasks.flatMap((t) => tasksOf(t, patterns, skipped, splits)).slice(0, 100),
    createdAt: at,
    updatedAt: at,
  };
}

const BY_TEMPO: Partial<Record<DrillKind, string>> = { timing: 'timing:', picking: 'pick:' };

/**
 * A completed task's drill reading, by the keys Daily Fret stored it under (newest scheme first). `first` is false
 * for the later parts of a split task, which its own id says nothing about. `used` holds the day's keys by tempo
 * that a task has taken: two tasks can't both have played them.
 */
function readingOf(day: Record<string, unknown>, task: Task | undefined, id: string, aliases: Record<string, unknown>, first: boolean, used: Set<string>): number | undefined {
  const results = isObj(day.drillResults) ? day.drillResults : {};
  const keys = first ? [id, str(aliases[id])] : [];
  if (task?.chords?.length === 2 && task.drill === 'changes') keys.push(`pair:${[...task.chords].sort().join('|')}`);
  if (task?.chords?.length && task.drill !== 'changes') keys.push(`pool:${[...new Set(task.chords)].sort().join('|')}`);
  for (const k of keys) if (k && num(results[k]) !== undefined) return num(results[k]);
  // The click-led drills are filed by tempo, which the task may have left since: the day's best at any. A 0 there is a
  // take that couldn't be measured.
  const start = task && BY_TEMPO[task.drill];
  // A pattern is filed as Daily Fret wrote it, which strumOf may have shortened.
  const played = (k: string) => (start ? k.startsWith(start) : !!task?.strum && k.startsWith('pattern:') && strumOf(k.slice(8).split('~')[0] ?? '') === task.strum);
  const taken = Object.keys(results).filter((k) => !used.has(k) && played(k) && num(results[k]));
  for (const k of taken) used.add(k);
  return taken.length ? Math.max(...taken.map((k) => num(results[k]) as number)) : undefined;
}

/** The unit Arpely's drill scores in (src/practice: Chords unitOf, the theory drills, strum timing). */
function unitOf(task: Task): string | null {
  switch (task.drill) {
    case 'trainer':
      return 'clean';
    case 'changes':
    case 'rotation':
      return task.seconds === 60 ? '/min' : 'changes';
    case 'circle':
    case 'ear':
    case 'chordtype':
    case 'nextchord':
      return 'right';
    case 'finder':
      return 'found';
    case 'playback':
      return 'phrases';
    case 'scales':
      return 'notes';
    case 'timing':
    case 'picking':
    case 'pattern':
      return '%';
    default:
      return null;
  }
}

export type LegacyReport = { days: number; marks: number; scores: number; routines: number; versions: number; skipped: string[] };

/**
 * Daily Fret's account document and its archive as an Arpely practice file. Pure: the dry run feeds it an
 * export, the sign-in feeds it the live document. What Arpely has no place for yet (spaced-repetition
 * recall, chord calibration, lesson journal, metronome, coach progress) stays in the old document.
 */
export function fromLegacy(doc: Record<string, unknown>, archive: { id: string; data: Record<string, unknown> }[], exportedAt = new Date()): { file: PracticeFile; report: LegacyReport } {
  const at = num(doc.updatedAt) ?? exportedAt.getTime();
  const patterns: Pattern[] = [];
  const skipped: string[] = [];
  const splits: Splits = new Map();
  const routines = (Array.isArray(doc.routines) ? doc.routines : []).flatMap((r) => routineOf(r, at, patterns, skipped, splits) ?? []);

  const versions: RoutineVersion[] = [];
  const version = (id: string, when: number | undefined, snapshot: unknown, routineId: unknown, reason: unknown) => {
    const routine = routineOf(snapshot, when ?? at, [], [], splits);
    if (routine) versions.push({ id, routineId: str(routineId, routine.id), reason: reason === 'deleted' ? 'delete' : 'edit', at: when ?? at, routine });
  };
  for (const a of archive) version(a.id, num(a.data.archivedAt), a.data.snapshot, a.data.routineId, a.data.reason);
  // Module acceptances kept their own archive; prefixed so an id can't replace a routineArchive entry.
  for (const [id, a] of Object.entries(isObj(doc.moduleRoutineArchive) ? doc.moduleRoutineArchive : {})) if (isObj(a)) version(`module:${id}`, num(a.at), a.snapshot, isObj(a.snapshot) ? a.snapshot.id : '', 'edited');

  // A task ticked on a past day may since have been edited away: its last archived shape still names it.
  const taskById = new Map<string, Task>();
  for (const v of [...versions].sort((a, b) => a.at - b.at)) for (const t of v.routine.tasks) taskById.set(t.id, t);
  for (const r of routines) for (const t of r.tasks) taskById.set(t.id, t);

  const aliases = isObj(doc.drillKeyAliases) ? doc.drillKeyAliases : {};
  const best = new Map<string, number>();
  const days: Record<string, DayLog> = {};
  let marks = 0;
  let scores = 0;
  const logs = isObj(doc.dailyLogs) ? doc.dailyLogs : {};
  for (const date of Object.keys(logs).sort()) {
    const day = logs[date];
    if (!isObj(day) || !/^\d{4}-\d\d-\d\d$/.test(date)) continue;
    const records = isObj(day.taskRecords) ? day.taskRecords : {};
    const noon = dayOfKey(date).setHours(12);
    const out: Record<string, Mark> = {};
    const used = new Set<string>();
    // A ticked task that is now split counts as all its parts done (the one-exercise-per-task rule).
    const ticked = [...new Set(strs(day.completedTaskIds))].flatMap((id) => (splits.get(id) ?? [{ id }]).map((t) => [t.id, id] as const));
    for (const [id, oldId] of ticked) {
      const rec = isObj(records[oldId]) ? records[oldId] : {};
      const task = taskById.get(id);
      const mark: Mark = { at: num(rec.at) ?? noon };
      const parts = splits.get(oldId)?.length ?? 1;
      const seconds = num(rec.seconds) !== undefined ? (num(rec.seconds) as number) / parts : task?.seconds;
      if (seconds !== undefined) mark.seconds = Math.round(seconds);
      const unit = task && unitOf(task);
      const value = unit ? readingOf(day, task, oldId, aliases, parts === 1 || id.endsWith(':1'), used) : undefined;
      if (unit && value !== undefined) {
        // The bar fills against the best before it, as a drill's own mark does (library.ts scoreMark).
        const top = Math.max(value, best.get(`${id} ${unit}`) ?? 0);
        best.set(`${id} ${unit}`, top);
        const text = unit.startsWith('/') || unit === '%' ? `${value}${unit}` : `${value} ${unit}`;
        mark.score = { text, fill: top ? value / top : 0, value, unit };
        scores++;
      }
      out[id] = mark;
      marks++;
    }
    const note = str(day.feedback).trim();
    if (Object.keys(out).length === 0 && !note) continue;
    days[date] = { date, marks: out, ...(note && { note: note.slice(0, 500) }) };
  }

  const ids = new Set(routines.map((r) => r.id));
  const active = str(doc.activeRoutineId);
  const knownChords = KNOWN_CHORDS.filter((c) => routines.some((r) => r.chords.includes(c)));
  const quick = Object.fromEntries(Object.entries(isObj(doc.quickPaths) ? doc.quickPaths : {}).filter(([id]) => ids.has(id)).map(([id, v]) => [id, strs(v).flatMap((t) => splits.get(t)?.map((p) => p.id) ?? [t])]));
  const meta: Partial<Meta> = {
    ...(ids.has(active) && { active }),
    ...(knownChords.length && { knownChords: [...knownChords] }),
    quick,
    // A Daily Fret player already has a plan: Arpely's first-run setup would only get in the way.
    onboarding: { status: 'completed', step: 3, chords: [...knownChords], heard: [], module: null, mic: false },
  };
  const saved = (Array.isArray(doc.strumPatterns) ? doc.strumPatterns : []).flatMap((p) => {
    if (!isObj(p)) return [];
    const strum = strumOf(str(p.strum));
    return strum && str(p.name) ? [{ name: str(p.name), strum }] : [];
  });
  const allPatterns = [...saved, ...patterns.filter((p) => !saved.some((s) => s.name.toLowerCase() === p.name.toLowerCase()))];

  const file: PracticeFile = {
    kind: 'arpely-practice',
    version: 1,
    exportedAt: exportedAt.toISOString(),
    stores: {
      routines: Object.fromEntries(routines.map((r) => [r.id, r])),
      history: Object.fromEntries(versions.map((v) => [v.id, v])),
      days,
      meta,
      ...(allPatterns.length && { prefs: { strumPatterns: allPatterns } }),
    },
  };
  return { file, report: { days: Object.keys(days).length, marks, scores, routines: routines.length, versions: versions.length, skipped } };
}
