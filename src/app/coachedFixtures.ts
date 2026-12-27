import { APP_PATHS } from './paths';
import type { SessionPlan } from '../plan/session';
import type { Run } from '../plan/run';
import type { Task } from '../store/model';
import { CHANGES, CHORDTYPE_TASK, CIRCLE_TASK, EAR_TASK, FINDER_TASK, NEXTCHORD_TASK, PATTERN, PICKING, PLAYBACK_TASK, ROTATION, SCALES_TASK, SPIDER_TASK, TIMING, TRAINER } from './drillFixtures';
import { LIVE_MIC, MIN, MODULE6, MODULE6_TASKS, task, todayCase, type Fixture } from './fixtureDays';

/** Practice's ROUTINE names three of the same tasks a little differently (frame.tsx), and its summary draws the pairs with ⇄: its cases draw those names. */
const PRACTICE_TITLES: Record<string, string> = { t1: 'Alternate picking', t4a: 'G ⇄ C', t4b: 'G ⇄ D', t4c: 'C ⇄ D', t6: 'Note finder', t7: 'Fade Into You' };
export const PRACTICE_TASKS = MODULE6_TASKS.map((t) => ({ ...t, title: PRACTICE_TITLES[t.id] ?? t.title }));

/** Every task before `at`, played out. */
const doneBefore = (tasks: Task[], at: number): Run['results'] => Object.fromEntries(tasks.slice(0, at).map((t) => [t.id, { outcome: 'done' as const, seconds: t.seconds }]));

export const coached = (now: Date, at: number, tasks = PRACTICE_TASKS, results = doneBefore(tasks, at), mode: SessionPlan['mode'] = 'coached'): Fixture => {
  const plan: SessionPlan = { mode, routineId: MODULE6.id, routineName: 'Module 6 routine', tasks, ...(mode === 'quick' ? { routine: PRACTICE_TASKS } : {}), createdAt: now.getTime() };
  return { ...todayCase(now, MODULE6), path: APP_PATHS.practice, plan, run: { planAt: plan.createdAt, at, results }, capo: 2, mic: LIVE_MIC };
};

/** A coached session with `t` in hand as its sixth step, where session.tsx's rail draws the spider walk. */
export const sixth = (now: Date, t: Task) => coached(now, 7, PRACTICE_TASKS.map((x) => (x.id === 't6' ? t : x)));

const TWO_LINES = 'Bring the ring finger across first for the D, and let every string ring before you move on.';
export const PAIR: Task = { ...CHANGES, note: TWO_LINES };

/** Every drill a coached session can hold, by the state that opens it. `note` is the timer at its fullest: three chords over a two-line note. */
export const COACHED_TASKS: Record<string, Task> = {
  changes: CHANGES,
  rotation: ROTATION,
  trainer: TRAINER,
  timing: TIMING,
  picking: PICKING,
  pattern: PATTERN,
  circle: CIRCLE_TASK,
  finder: FINDER_TASK,
  scales: SCALES_TASK,
  spider: SPIDER_TASK,
  ear: EAR_TASK,
  playback: PLAYBACK_TASK,
  chordtype: CHORDTYPE_TASK,
  nextchord: NEXTCHORD_TASK,
  pair: PAIR,
  timerpair: task('timerpair', 'Slow changes', 'none', 2 * MIN, { chords: ['G', 'C'], note: TWO_LINES }),
  timer: task('timer', 'Slow changes', 'none', 2 * MIN, { chords: ['G', 'C', 'D'] }),
  note: task('note', 'Slow changes', 'none', 2 * MIN, { chords: ['G', 'C', 'D'], note: TWO_LINES }),
};
