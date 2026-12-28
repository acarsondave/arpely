/* What Arpely keeps about practice, and the rules over it that don't need a database:
   the streak, missed days, Quick Paths' selection and the routine JSON format. */

import type { Recall } from '../drills/recall';
import type { EarMeta } from './earLog';
import type { Matching } from './prefTypes';
import { lineAt, taskLines, type ImportResult } from './routineImport';

export type Lane = 'picking' | 'chords' | 'changes' | 'rhythm' | 'theory' | 'songs';

/** The drills a task can run. A task only names one. */
export type DrillKind =
  | 'none'
  | 'changes'
  | 'trainer'
  | 'rotation'
  | 'reinforce'
  | 'timing'
  | 'pattern'
  | 'picking'
  | 'finder'
  | 'circle'
  | 'ear'
  | 'playback'
  | 'chordtype'
  | 'nextchord'
  | 'scales'
  | 'spider'
  | 'song';

const TIMER_ONLY = { kind: 'none', label: 'Timer only', lane: 'theory' } as const;

/** The drills whose task carries chords: the ones Edit chords opens on. */
export const CHORD_DRILLS: readonly DrillKind[] = ['changes', 'trainer', 'reinforce', 'rotation'];

export const DRILLS: readonly { kind: DrillKind; label: string; lane: Lane }[] = [
  TIMER_ONLY,
  { kind: 'changes', label: 'One-minute changes', lane: 'changes' },
  { kind: 'trainer', label: 'Chord trainer', lane: 'chords' },
  { kind: 'rotation', label: 'Chord rotation', lane: 'chords' },
  { kind: 'reinforce', label: 'Chord reinforcement', lane: 'chords' },
  { kind: 'timing', label: 'Strum timing', lane: 'rhythm' },
  { kind: 'pattern', label: 'Strum pattern', lane: 'rhythm' },
  { kind: 'picking', label: 'Alternate picking', lane: 'picking' },
  { kind: 'finder', label: 'Note finder', lane: 'theory' },
  { kind: 'circle', label: 'Note circle', lane: 'theory' },
  { kind: 'ear', label: 'Ear training', lane: 'theory' },
  { kind: 'playback', label: 'Play it back', lane: 'theory' },
  // The ear quiz, one kind per task (one exercise per task); intervals stay in Ear training above.
  { kind: 'chordtype', label: 'Chord type by ear', lane: 'theory' },
  { kind: 'nextchord', label: 'Next chord by ear', lane: 'theory' },
  { kind: 'scales', label: 'Scales', lane: 'picking' },
  { kind: 'spider', label: 'Spider', lane: 'picking' },
  { kind: 'song', label: 'Song', lane: 'songs' },
];

const DRILL_KINDS = new Set<string>(DRILLS.map((d) => d.kind));
const isDrillKind = (k: unknown): k is DrillKind => typeof k === 'string' && DRILL_KINDS.has(k);
export const drillOf = (kind: DrillKind) => DRILLS.find((d) => d.kind === kind) ?? TIMER_ONLY;

/** One exercise. Pairs and blocks never share a task, so each gets its own result and its own tick. */
export type Task = {
  id: string;
  title: string;
  drill: DrillKind;
  /** How long the task runs, in whole seconds. */
  seconds: number;
  note: string;
  /** The name the task was created under when a save split it into several (shown as a group). */
  group?: string;
  /** The two chords of a changes pair, or the chords a chord drill works on. */
  chords?: string[];
  /** Strum pattern tempo, in beats per minute. */
  tempo?: number;
  /** The strum pattern as written, when the task has its own; otherwise its title names one (audio/pattern.ts). */
  strum?: string;
};

/** How a strum pattern is written: a 4/4 bar of eighths, or "68." and a 6/8 bar by the click or with a strum between clicks too. */
export const isStrum = (written: string) => /^([DU-]{8}|68\.([DU-]{6}|[DU-]{12}))$/.test(written);

/** The part of a strum task's title that names its pattern: a split task is titled "<group> · <block>". */
export const patternName = (title: string) => title.split(' · ').pop()?.trim() ?? '';

export type Routine = {
  id: string;
  name: string;
  /** "Chords you know": the vocabulary chord drills pick from. */
  chords: string[];
  tasks: Task[];
  createdAt: number;
  updatedAt: number;
};

/**
 * A task done today. Its length is kept so later edits don't rewrite past days' minutes; marks
 * written before that fall back to the task's current length.
 */
export type Mark = {
  at: number;
  seconds?: number;
  /** Ticked with "I did this", not played through. Older marks can't tell, so they read as played. */
  hand?: true;
  /** What the drill measured, as its row shows it: the text beside a bar filled to `fill` (0-1). Hand ticks have none. */
  score?: { text: string; fill: number; /** The number behind `text`, with its unit, for the inspector's last results. */ value?: number; unit?: string; /** How each counted rep rang, in order (reps.ts packReps); absent before grades were kept. */ reps?: string; /** The Matching setting the reps were counted on. */ matching?: Matching; /** The day's most clean reps, when another take had more than this one (reps.ts keepClean). */ topClean?: number };
};

/** Everything logged on one local calendar day. Absent from the store when nothing was. */
export type DayLog = {
  date: string;
  marks: Record<string, Mark>;
  /** The end-of-day jotter. */
  note?: string;
};

/** A routine as it was before something changed it. Restoring adds it back as a new routine. */
export type RoutineVersion = {
  id: string;
  routineId: string;
  reason: 'edit' | 'delete';
  at: number;
  routine: Routine;
};

export type OnboardingStep = 1 | 2 | 3;
export type Onboarding = {
  status: 'open' | 'completed' | 'dismissed';
  step: OnboardingStep;
  /** Chords tapped in C2 (heard ones are kept with them). */
  chords: string[];
  heard: string[];
  /** The module picked by hand over the one the chords suggest. */
  module: number | null;
  /** Whether the microphone was heard in C1, which decides how the first plan is counted. */
  mic: boolean;
};

/** What the last delete took, kept in the same write as the delete so Undo can always put it back. */
export type Undo =
  | { kind: 'task'; at: number; routineId: string; index: number; task: Task }
  | { kind: 'routine'; at: number; routine: Routine; versionId: string; wasActive: boolean };

/** Quick-add's minutes before one has been chosen. */
export const QUICK_MINUTES = 2;

export type Meta = EarMeta & {
  active: string;
  onboarding: Onboarding;
  undo: Undo;
  /** Quick Paths' last selection per routine id. */
  quick: Record<string, string[]>;
  /** The quick-add duration chip last used, in minutes. */
  quickMinutes: number;
  /** Written by older apps, whose Today had a missed-day nudge. Never read; kept so their files and accounts still pass. */
  nudgeDismissed: string;
  /** Clips kept in Footage, the Footage tool's count; keeping and deleting a clip recount it. Fixtures seed it. */
  footageTakes: number;
  /** The chords the player knows, one list for the user (not per routine). Onboarding seeds it. */
  knownChords: string[];
  /** The day the end-of-day jotter last opened by itself, so it opens once a day. */
  jotterOffered: string;
  /** The film offer's answer; it is asked once. Sessions film while it is 'on'. */
  film: 'on' | 'off';
  /** The note finder's ladder: the rung in hand (0 = lowest) and its clean-run pips. */
  finder: { at: number; pips: number };
  /** Play it back's level (0 = lowest) and its clean phrases in a row. */
  playback: { at: number; pips: number };
  /** The ear quiz by kind: the level, right answers in a row, and the items missed still to come back. */
  quiz: Partial<Record<'chordtype' | 'nextchord', { at: number; pips: number; missed: string[] }>>;
  /** What is remembered of the note circle, by question id. */
  circle: Recall;
  /** Where bringing Daily Fret practice across last stopped: the old document's `updatedAt`, its latest day,
      that day's ticks and whether it had a note, and all days (absent in older records) and routines seen;
      whether the strums and the scores earlier conversions dropped have been looked for, and the strum tasks
      whose pattern the old archive doesn't have. */
  legacy: { at: number; day: string; ids: string[]; note?: boolean; days?: string[]; routines?: string[]; strums?: boolean; scores?: boolean; bare?: string[] };
};

export const TASK_LIMIT = 100;
export const NAME_MAX = 60;
export const TITLE_MAX = 80;
export const NOTE_MAX = 500;

export const newId = () => crypto.randomUUID();

/* ---------------------------------------------------------------- days */

/** The local calendar day of `d`, YYYY-MM-DD. Days roll over at local midnight, not UTC. */
export function dateKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** The local date a `dateKey` names. */
export function dayOfKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
}

/** The day `n` calendar days before `d` (date arithmetic, so DST days still count as one). */
const daysBefore = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - n);

/**
 * Consecutive practised days ending today, or ending yesterday while today is still open:
 * a streak isn't lost until a whole day passes without practice.
 */
export function streak(practised: ReadonlySet<string>, now: Date): number {
  const start = practised.has(dateKey(now)) ? 0 : 1;
  let n = 0;
  while (practised.has(dateKey(daysBefore(now, start + n)))) n++;
  return n;
}

/** The longest run of consecutive practised days ever (Today's streak chip and Progress). */
export function bestStreak(practised: ReadonlySet<string>): number {
  let best = 0;
  for (const d of practised) {
    const [y, m, day] = d.split('-').map(Number) as [number, number, number];
    // Only count from the first day of each run, so the scan stays linear.
    if (practised.has(dateKey(new Date(y, m - 1, day - 1)))) continue;
    let n = 1;
    while (practised.has(dateKey(new Date(y, m - 1, day + n)))) n++;
    best = Math.max(best, n);
  }
  return best;
}

/** This week, Monday to Sunday, with whether each day was practised; days still to come are `future`. */
export function week(practised: ReadonlySet<string>, now: Date): { date: string; done: boolean; future: boolean }[] {
  const sinceMonday = (now.getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => {
    const date = dateKey(daysBefore(now, sinceMonday - i));
    return { date, done: practised.has(date), future: i > sinceMonday };
  });
}

/** Full days missed since the last practice, counted up to 7. None for someone who has never practised, or already has today. */
export function daysMissed(practised: ReadonlySet<string>, now: Date): number {
  if (practised.size === 0 || practised.has(dateKey(now))) return 0;
  let missed = 0;
  while (missed < 7 && !practised.has(dateKey(daysBefore(now, missed + 1)))) missed++;
  return missed;
}

/* ---------------------------------------------------------------- tasks */

/** The tempo a strum pattern starts at when its task has none. */
export const PATTERN_BPM = 90;

export const minutesOf = (tasks: readonly Pick<Task, 'seconds'>[]) => Math.round(tasks.reduce((s, t) => s + t.seconds, 0) / 60);

/** "1:00", "12:30": a task's length as the list shows it. */
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/**
 * Quick Paths' opening selection: what was picked last time, minus tasks done today
 * and tasks that no longer exist. With no memory yet, or a memory of tasks since split or
 * deleted, every task not done today.
 */
export function quickSelection(tasks: readonly Task[], remembered: readonly string[] | undefined, doneToday: ReadonlySet<string>): string[] {
  const open = tasks.filter((t) => !doneToday.has(t.id));
  const keep = new Set(remembered);
  // An empty memory is a choice (the last Quick was cleared), so it stays empty.
  if (!remembered || (keep.size > 0 && !tasks.some((t) => keep.has(t.id)))) return open.map((t) => t.id);
  return open.filter((t) => keep.has(t.id)).map((t) => t.id);
}

/* ---------------------------------------------------------------- routine JSON */

/** The import/export format: what a person or an AI edits. Ids and dates stay on the device. */
type RoutineJson = {
  name: string;
  chords?: string[];
  tasks: { title: string; drill?: DrillKind; minutes: number; note?: string; group?: string; chords?: string[]; tempo?: number; strum?: string }[];
};

export function exportRoutine(r: Routine): string {
  const json: RoutineJson = {
    name: r.name,
    chords: r.chords,
    tasks: r.tasks.map((t) => ({
      title: t.title,
      drill: t.drill,
      minutes: t.seconds / 60,
      ...(t.note ? { note: t.note } : {}),
      ...(t.group ? { group: t.group } : {}),
      ...(t.chords ? { chords: t.chords } : {}),
      ...(t.tempo ? { tempo: t.tempo } : {}),
      ...(t.strum ? { strum: t.strum } : {}),
    })),
  };
  return JSON.stringify(json, null, 2);
}

/**
 * Reads a pasted routine. Errors point at a line: the JSON syntax error's own position, or the
 * task that breaks a rule. Accepts the export format or a bare array of tasks.
 */
export function parseImport(text: string, id: () => string = newId): ImportResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const pos = /position (\d+)/.exec(msg);
    const line = /line (\d+)/.exec(msg);
    return {
      ok: false,
      line: line ? Number(line[1]) : pos ? lineAt(text, Number(pos[1])) : null,
      message: line || pos ? 'This isn’t valid JSON' : 'Arpely couldn’t read this as JSON',
    };
  }
  const root = Array.isArray(raw) ? { tasks: raw } : raw;
  if (!root || typeof root !== 'object' || !Array.isArray((root as { tasks?: unknown }).tasks)) {
    return { ok: false, line: 1, message: 'Expected a "tasks" list' };
  }
  const { name, chords, tasks } = root as { name?: unknown; chords?: unknown; tasks: unknown[] };
  const lines = taskLines(text);
  if (tasks.length === 0) return { ok: false, line: 1, message: 'The "tasks" list is empty' };
  if (tasks.length > TASK_LIMIT) return { ok: false, line: lines[TASK_LIMIT] ?? 1, message: `A routine holds up to ${TASK_LIMIT} tasks` };
  const out: Task[] = [];
  for (const [i, t] of tasks.entries()) {
    const fail = (message: string): ImportResult => ({ ok: false, line: lines[i] ?? 1, message: `Task ${i + 1}: ${message}` });
    if (!t || typeof t !== 'object') return fail('expected an object');
    const o = t as Record<string, unknown>;
    if (typeof o.title !== 'string' || !o.title.trim()) return fail('needs a title');
    if (o.title.length > TITLE_MAX) return fail(`title is over ${TITLE_MAX} characters`);
    if (o.drill !== undefined && !isDrillKind(o.drill)) return fail(`unknown drill "${String(o.drill)}"`);
    if (typeof o.minutes !== 'number' || !(o.minutes >= 0.5) || o.minutes > 120) return fail('minutes must be a number from 0.5 to 120');
    if (o.note !== undefined && typeof o.note !== 'string') return fail('note must be text');
    if (o.group !== undefined && (typeof o.group !== 'string' || !o.group.trim() || o.group.length > TITLE_MAX)) return fail(`group must be a name up to ${TITLE_MAX} characters`);
    if (o.chords !== undefined && !(Array.isArray(o.chords) && o.chords.every((c) => typeof c === 'string'))) return fail('chords must be a list of chord names');
    if (o.tempo !== undefined && (typeof o.tempo !== 'number' || o.tempo < 30 || o.tempo > 300)) return fail('tempo must be 30 to 300');
    if (o.strum !== undefined && !(typeof o.strum === 'string' && isStrum(o.strum))) return fail('strum must be a bar of D, U and -, like D-DU-UDU');
    out.push({
      id: id(),
      title: o.title.trim(),
      drill: isDrillKind(o.drill) ? o.drill : 'none',
      // Whole seconds, not the editor's 30 s steps: an exported 2:21 song (2.35 minutes) comes back as 2:21.
      seconds: Math.round(o.minutes * 60),
      note: typeof o.note === 'string' ? o.note.slice(0, NOTE_MAX) : '',
      ...(typeof o.group === 'string' ? { group: o.group.trim() } : {}),
      ...(Array.isArray(o.chords) ? { chords: o.chords as string[] } : {}),
      ...(typeof o.tempo === 'number' ? { tempo: o.tempo } : {}),
      ...(typeof o.strum === 'string' && o.drill === 'pattern' ? { strum: o.strum } : {}),
    });
  }
  const validChords = Array.isArray(chords) && chords.every((c) => typeof c === 'string');
  return {
    ok: true,
    name: typeof name === 'string' && name.trim() ? name.trim().slice(0, NAME_MAX) : null,
    chords: validChords ? (chords as string[]) : null,
    tasks: out,
  };
}

/**
 * Tasks in list order, with the tasks a save split from one (same `group`, side by side) kept together
 * under its name. Today lists a group under a caption; practice draws it as one step with parts.
 */
export type TaskRun = { group: string | null; title: string; tasks: Task[]; first: number };

export function runsOf(tasks: readonly Task[]): TaskRun[] {
  const runs: TaskRun[] = [];
  tasks.forEach((t, i) => {
    const last = runs.at(-1);
    const group = t.group ?? null;
    if (last && group !== null && last.group === group) last.tasks.push(t);
    else runs.push({ group, title: group ?? t.title, tasks: [t], first: i });
  });
  return runs;
}
