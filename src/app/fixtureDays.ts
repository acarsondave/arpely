import type { SessionPlan } from '../plan/session';
import type { Run } from '../plan/run';
import type { InputScript } from '../audio/scripted';
import type { UserRiff } from '../store/db';
import { dateKey, type DayLog, type Mark, type Onboarding, type Routine, type Task } from '../store/model';

export const MIN = 60;

export const task = (id: string, title: string, drill: Task['drill'], seconds: number, extra: Partial<Task> = {}): Task => ({ id, title, drill, seconds, note: '', ...extra });

/** The sample routine's tasks, with Module 6 Changes saved as its three pairs as the editor would. */
export const MODULE6_TASKS: Task[] = [
  task('t1', 'Alternate Picking', 'picking', MIN, { tempo: 90 }),
  task('t2', 'G Chord Perfect', 'trainer', 2 * MIN, { chords: ['G'] }),
  task('t3', 'D Chord Perfect', 'trainer', MIN, { chords: ['D'] }),
  task('t4a', 'G ↔ C', 'changes', MIN, { chords: ['G', 'C'], group: 'Module 6 Changes' }),
  task('t4b', 'G ↔ D', 'changes', MIN, { chords: ['G', 'D'], group: 'Module 6 Changes' }),
  task('t4c', 'C ↔ D', 'changes', MIN, { chords: ['C', 'D'], group: 'Module 6 Changes' }),
  task('t5', '6/8 Strumming', 'timing', 2 * MIN, { tempo: 110 }),
  task('t6', 'Note Finder', 'finder', MIN),
  task('t7', 'Song: Fade Into You', 'song', 4 * MIN + 55, { note: 'Mazzy Star · capo 2' }),
];

/**
 * Today lists Module 6 Changes as one row (lane `changes`, 3:00) while its
 * Quick sheet lists the three pairs. A hand-made routine like this one is a single task, so Today's
 * cases use it and only b2-quick and the Practice cases use the split pairs above.
 */
export const TODAY_TASKS: Task[] = [
  ...MODULE6_TASKS.slice(0, 3),
  task('t4', 'Module 6 Changes', 'changes', 3 * MIN, { chords: ['G', 'C', 'D'], note: 'G↔C · G↔D · C↔D' }),
  ...MODULE6_TASKS.slice(6),
];

// The library lists routines by creation time, so each fixture routine gets the next tick: the switcher's order is then the order they are written in.
let created = 0;
export const routine = (id: string, name: string, chords: string[], tasks: Task[]): Routine => ({ id, name, chords, tasks, createdAt: created++, updatedAt: 0 });

export const MODULE6 = routine('module-6', 'Module 6', ['G', 'C', 'D'], MODULE6_TASKS);
export const MODULE6_TODAY = routine('module-6', 'Module 6', ['G', 'C', 'D'], TODAY_TASKS);

/** The switcher's other routines (today/shell.tsx ROUTINES): their task counts and minutes. */
export const OTHERS: Routine[] = [
  routine('warm-up', 'Morning warm-up', [], [
    task('w1', 'Spider walk', 'none', 3 * MIN),
    task('w2', 'Alternate Picking', 'picking', 3 * MIN, { tempo: 80 }),
    task('w3', 'Open strings', 'finder', 2 * MIN),
    task('w4', 'Down-up strum', 'timing', 2 * MIN, { tempo: 70 }),
  ]),
  routine('fade', 'Fade Into You', ['G', 'A', 'Em'], [
    task('f1', 'G ↔ A', 'changes', 3 * MIN, { chords: ['G', 'A'] }),
    task('f2', 'A ↔ Em', 'changes', 3 * MIN, { chords: ['A', 'Em'] }),
    task('f3', 'Song: Fade Into You', 'song', 6 * MIN, { note: 'Mazzy Star · capo 2' }),
  ]),
  routine('barre', 'Barre chord bootcamp', ['F', 'Bm'], [
    task('b1', 'F Chord Perfect', 'trainer', 4 * MIN, { chords: ['F'] }),
    task('b2', 'Bm Chord Perfect', 'trainer', 4 * MIN, { chords: ['Bm'] }),
    task('b3', 'F ↔ Bm', 'changes', 4 * MIN, { chords: ['F', 'Bm'] }),
    task('b4', 'F ↔ C', 'changes', 4 * MIN, { chords: ['F', 'C'] }),
    task('b5', 'Barre rotation', 'rotation', 4 * MIN, { chords: ['F', 'Bm'] }),
  ]),
];

export const COMPLETED: Onboarding = { status: 'completed', step: 3, chords: ['G', 'C', 'D'], heard: [], module: null, mic: true };

export const daysBefore = (now: Date, n: number) => dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));

/** Minutes on each earlier day this week (Mon to Wed), logged as one mark on the song. */
const WEEK_MINUTES = [24, 31, 18];

/**
 * A history: a streak of `streak` days ending yesterday, and a 31-day run before a
 * one-day gap. Earlier days this week carry WEEK_MINUTES; the rest log the song's length.
 */
export function history(now: Date, streak: number): DayLog[] {
  const days = new Map<string, DayLog>();
  const mark = (date: string, seconds: number) => days.set(date, { date, marks: { t7: { at: 0, seconds } } });
  const sinceMonday = (now.getDay() + 6) % 7;
  const end = 1 + streak;
  for (let n = 1; n < end; n++) mark(daysBefore(now, n), (n <= sinceMonday ? (WEEK_MINUTES[sinceMonday - n] ?? 5) : 5) * MIN);
  for (let n = end + 1; n < end + 32; n++) mark(daysBefore(now, n), 5 * MIN);
  return [...days.values()];
}

export type Fixture = { routines?: Routine[]; active?: string; onboarding?: Onboarding; days?: DayLog[]; capo?: number; quick?: string[]; plan?: SessionPlan; run?: Run; path?: string; takes?: number; known?: string[]; mic?: InputScript; tipSeen?: boolean; /** b2-jotter: the end-of-day sheet may open (every other case has seen it today). */ jotter?: boolean; film?: 'on' | 'off'; /** Films every session, so the session opens on "Film today?". */ filmEvery?: boolean; /** The note finder's ladder. */ finder?: { at: number; pips: number }; /** Play it back: the level and its clean pips. */ playback?: { at: number; pips: number }; /** The ear quiz's standing by kind. */ quiz?: Record<string, { at: number; pips: number; missed: string[] }>; camera?: 'live' | 'denied'; riffs?: UserRiff[]; /** b7-tune: no recent tuning check, so the note drill opens on it. */ tuneCheck?: false };

/**
 * Today's day log. Each mark is [task id, minutes practised]: the day band has 7 of 15
 * minutes done and Thursday at 7 in "This week 80", against 3 minutes of task length on its two done
 * rows, so the marks carry the time spent rather than the tasks' lengths.
 */
export const today = (now: Date, marks: [string, number, Mark['score'], number?][]): DayLog => ({
  date: dateKey(now),
  // `ago` is how long before now the tick was made: an hour by default, 1s for the one Undo still covers.
  marks: Object.fromEntries(marks.map(([id, min, score, ago = 3_600_000]) => [id, { at: now.getTime() - ago, seconds: min * MIN, score }])),
});

/** The clean runs before today, oldest first, on the days before it (offset 1 is yesterday). */
const RESULTS: Record<string, number[]> = { t3: [22, 27, 31, 34, 38], t2: [30, 33, 36, 38] };
/** Both tasks' best ever is 41, set before the last five. */
const BEST_AT = 8;

/** The earlier results as zero-length marks, so they add no minutes to the week or the streak. */
const withResults = (now: Date, days: DayLog[]): DayLog[] => {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const put = (n: number, id: string, value: number) => {
    const date = daysBefore(now, n);
    const day = byDate.get(date) ?? { date, marks: {} };
    byDate.set(date, { ...day, marks: { ...day.marks, [id]: { at: 0, seconds: 0, score: { text: `${value} clean`, fill: value / 41, value, unit: 'clean' } } } });
  };
  for (const [id, values] of Object.entries(RESULTS)) {
    values.forEach((v, i) => put(values.length - i, id, v));
    put(BEST_AT, id, 41);
  }
  return [...byDate.values()];
};

/** Today with tasks 1 and 2 done today in 7 minutes (92%, 41 clean), a 23-day streak and a best of 31 (b2-today). */
export const todayCase = (now: Date, m6 = MODULE6_TODAY): Fixture => ({
  routines: [m6],
  active: m6.id,
  onboarding: COMPLETED,
  // The desk tools show 6 filmed takes on Footage.
  takes: 6,
  days: withResults(now, [...history(now, 22), today(now, [['t1', 3, { text: '92%', fill: 0.92 }], ['t2', 4, { text: '41 clean', fill: 0.82, value: 41, unit: 'clean' }, 1000]])]),
});


/**
 * The live input: the desktop shell's "MacBook Pro Mic" with 5 of 8 bars, and
 * setup's chord legend with 3 of 5 (phone) and 7 of 12 (desktop). 9/16 is the one level, after
 * useInputLevel's sixteenths, that lights exactly those bars in all three meters.
 */
export const LIVE_MIC: InputScript = { device: 'MacBook Pro Mic', level: 9 / 16 };
