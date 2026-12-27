import { APP_PATHS } from './paths';
import type { SessionPlan } from '../plan/session';
import type { Task } from '../store/model';
import type { ChordRun } from './chordResults';
import { LIVE_MIC, MIN, MODULE6, daysBefore, task, todayCase, type Fixture } from './fixtureDays';

/** The gate's drill (session.tsx MicGate): one minute of chord changes, started on its own. */
export const CHANGES = task('changes', 'Chord changes', 'changes', MIN, { chords: ['G', 'C'] });
/** chords.tsx D9 and D3: a rotation minute and a two-minute trainer block, started on their own. */
export const ROTATION = task('rotation', 'Anchor rotation', 'rotation', MIN, { chords: ['D', 'A', 'E'] });
export const TRAINER = task('trainer', 'G Chord Perfect', 'trainer', 2 * MIN, { chords: ['G', 'D', 'C'] });

/** The drill's earlier runs (chords.tsx): last 26, best 31 for changes; 30 and 36 for rotation; 38 and 41 clean for the trainer. */
const CHORD_HISTORY: Record<string, [number, number, string]> = { changes: [26, 31, '/min'], rotation: [30, 36, '/min'], trainer: [38, 41, 'clean'], timing: [79, 86, '%'], picking: [71, 82, '%'], pattern: [80, 92, '%'], circle: [15, 18, 'right'], finder: [12, 14, 'found'], ear: [7, 13, 'right'], playback: [5, 8, 'phrases'], chordtype: [9, 12, 'right'], nextchord: [6, 9, 'right'], scales: [9, 12, 'notes'], spider: [80, 84, 'bpm'] };
export const CIRCLE_TASK = task('circle', 'Note circle', 'circle', MIN);
export const EAR_TASK = task('ear', 'Interval ear', 'ear', MIN);
export const FINDER_TASK = task('finder', 'Note finder', 'finder', MIN);
export const PLAYBACK_TASK = task('playback', 'Play it back', 'playback', MIN);
/** ear.tsx b7: four notes with the start given, two clean phrases in a row. */
export const PLAYBACK_LEVEL = { at: 2, pips: 2 };
export const CHORDTYPE_TASK = task('chordtype', 'Chord type by ear', 'chordtype', MIN);
export const NEXTCHORD_TASK = task('nextchord', 'Next chord by ear', 'nextchord', MIN);
export const SCALES_TASK = task('scales', 'Scales', 'scales', 2 * MIN);
export const SPIDER_TASK = task('spider', 'Spider', 'spider', 2 * MIN);
/** theory.tsx D13 asks C on the A string: first position, one clean run short of clearing it. */
export const FINDER_LADDER = { at: 3, pips: 1 };

/** A chord drill started on its own with the mic on, hearing `run`; its earlier best and last on the days before. */
export function chordCase(now: Date, t: Task, run: Pick<ChordRun, 'strums' | 'history'> & { every?: number }): Fixture {
  const plan: SessionPlan = { mode: 'task', routineId: MODULE6.id, routineName: 'Module 6', tasks: [t], createdAt: now.getTime() };
  const base = todayCase(now, MODULE6);
  const [last, best, unit] = CHORD_HISTORY[t.drill] as [number, number, string];
  const mark = (value: number) => ({ at: 0, seconds: 0, score: { text: `${value}${unit === 'clean' || unit === 'right' || unit === 'found' ? ` ${unit}` : unit}`, fill: value / best, value, unit } });
  const days = new Map((base.days ?? []).map((d) => [d.date, d]));
  const put = (n: number, value: number) => {
    const date = daysBefore(now, n);
    const day = days.get(date) ?? { date, marks: {} };
    days.set(date, { ...day, marks: { ...day.marks, [t.id]: mark(value) } });
  };
  if (run.history) {
    put(3, best);
    put(1, last);
  }
  return { ...base, path: APP_PATHS.practice, plan, days: [...days.values()], mic: { ...LIVE_MIC, strums: run.strums, strumEvery: run.every } };
}

/** rhythm.tsx D10: a strum-timing minute at 80 bpm, started on its own. */
export const TIMING = task('timing', 'Strum timing', 'timing', MIN, { tempo: 80 });
/** rhythm.tsx HITS: where the strums land against the click, in ms. */
const GROOVE = [-14, 6, -9, 18, -3, 11, -22, 4, -6, 9, -11, 2, 15, -4];
/** `n` strums, `off` of them well outside the in-time window, the rest the groove (a little tighter) moved `shift` ms. */
const take = (n: number, off: number, shift = 0) => {
  const step = off ? Math.floor(n / off) : n + 1;
  return Array.from({ length: n }, (_, i) => (i % step === 1 && i < off * step ? (i % 2 ? 44 : -41) : Math.round((GROOVE[i % GROOVE.length] as number) * 0.8) + shift));
};
type TimingRun = { hits: number[]; click: 'heard' | 'waiting' | 'deaf'; history: boolean };
export const TIMING_LIVE: Record<string, TimingRun> = {
  listening: { hits: [...GROOVE.slice(0, 13), 44], click: 'heard', history: true },
  heard: { hits: [...GROOVE.slice(0, 8), -41, ...GROOVE.slice(8)], click: 'heard', history: true },
  waiting: { hits: [], click: 'waiting', history: true },
  // The click is switched off with M; the take until then is the listening one.
  noclick: { hits: [], click: 'heard', history: true },
  deaf: { hits: [], click: 'deaf', history: true },
};
export const TIMING_RESULTS: Record<string, TimingRun> = {
  normal: { hits: take(50, 9, -9), click: 'heard', history: true },
  best: { hits: take(100, 11, -9), click: 'heard', history: true },
  first: { hits: take(50, 13, -9), click: 'heard', history: false },
  withheld: { hits: take(5, 0), click: 'heard', history: true },
  zero: { hits: [], click: 'heard', history: true },
};
export const timingCase = (now: Date, run: TimingRun, of = TIMING): Fixture => {
  const base = chordCase(now, of, { strums: [], history: run.history });
  return { ...base, mic: { ...LIVE_MIC, timing: { hits: run.hits, click: run.click } } };
};

/** Alternate picking for a minute at 60 bpm: two thirds through, and at the end, the angled half looser than the flat one. */
export const PICKING = task('picking', 'Alternate picking', 'picking', MIN, { tempo: 60 });
const PICKED = take(60, 12, -11).map((ms, i) => (i >= 30 && i % 3 === 0 ? 72 : ms));
export const PICKING_LIVE: Record<string, TimingRun> = {
  flat: { hits: PICKED.slice(0, 14), click: 'heard', history: true },
  angled: { hits: PICKED.slice(0, 41), click: 'heard', history: true },
  waiting: TIMING_LIVE.waiting as TimingRun,
  deaf: TIMING_LIVE.deaf as TimingRun,
};
export const PICKING_RESULTS: Record<string, TimingRun> = { normal: { hits: PICKED, click: 'heard', history: true }, zero: TIMING_RESULTS.zero as TimingRun };
export const pickingCase = (now: Date, run: TimingRun): Fixture => timingCase(now, run, PICKING);

/** rhythm.tsx D11: old faithful at 90 bpm for two minutes, started on its own. */
export const PATTERN = task('pattern', 'Old faithful', 'pattern', 2 * MIN, { tempo: 90 });
/** Old faithful's eight slots, D-DU-UDU: a strum's offset in ms where it plays, none where it rests. */
const FAITHFUL = [-8, null, 6, -12, null, 9, -4, 14];
/** The same bar with the ups too quiet for the mic: only the downs come back. */
const FAITHFUL_DOWNS = FAITHFUL.map((ms, i) => ([3, 5, 7].includes(i) ? null : ms));
type PatternRun = { slots: (number | null)[]; history: boolean };
/** `bars` bars of `bar`, the live take stopping on count 2-and (slot 3). */
const bars = (bar: (number | null)[], n: number, tail = 0) => [...Array.from({ length: n }, () => bar).flat(), ...bar.slice(0, tail)];
export const PATTERN_LIVE: Record<string, PatternRun> = {
  playing: { slots: bars(FAITHFUL, 2, 3), history: true },
  quiet: { slots: bars(FAITHFUL_DOWNS, 2, 3), history: true },
};
export const PATTERN_RESULTS: Record<string, PatternRun> = {
  normal: { slots: bars(FAITHFUL.map((ms, i) => (i === 5 ? 41 : ms)), 6), history: true },
  quiet: { slots: bars(FAITHFUL_DOWNS, 6), history: true },
};
export const patternCase = (now: Date, run: PatternRun): Fixture => {
  const base = chordCase(now, PATTERN, { strums: [], history: run.history });
  return { ...base, mic: { ...LIVE_MIC, pattern: { slots: run.slots, click: 'heard' } } };
};
