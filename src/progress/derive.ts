import { moduleForChords, MODULES, taught } from '../plan/curriculum';
import { activeRoutine, knownChordsOf, practisedDays, type LibraryState } from '../store/library';
import { bestStreak, dateKey, DRILLS, drillOf, streak, type Lane, type Routine, type Task } from '../store/model';
import { freeTask, freeTaskId, marksOf } from '../store/freeDrills';
import { splitReps } from '../store/reps';

/** Lanes in the order the bars stack and the legend reads (bottom of the bar first). */
export const LANES: readonly Lane[] = ['picking', 'chords', 'changes', 'rhythm', 'theory', 'songs'];

/** The heatmap's span: sixteen Monday-to-Sunday columns ending with this week. */
export const HEAT_WEEKS = 16;

type ChangesRow = { pair: string; best: number; /** Set when the best is from the last week. */ bestOn: string | null; series: number[]; /** Clean reps of each run in `series`; null where grades weren't kept. */ clean: (number | null)[]; /** Clean reps of the best run. */ bestClean: number | null };
type OldChangesRow = { pair: string; best: number; routine: string };
type JourneyRow = { n: number; title: string; state: 'done' | 'now' | 'locked' };

export type ProgressView = {
  /** The first practised day, or null before any practice. */
  since: string | null;
  streak: number;
  best: number;
  seconds: { all: number; month: number };
  /** Whole minutes per practised day, on average. */
  average: number;
  /** HEAT_WEEKS × 7 cells, Monday first; null for days after today. */
  heat: (0 | 1 | 2 | 3 | 4 | null)[];
  heatDays: { practised: number; of: number };
  /** The column each month's label starts at, for the desktop heatmap. */
  months: { date: string; col: number }[];
  /** This week, Monday to Sunday: seconds per lane per day. */
  week: { date: string; lanes: Record<Lane, number> | null }[];
  changes: ChangesRow[];
  oldChanges: OldChangesRow[];
  journey: JourneyRow[];
};

const daysBefore = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - n);
const zero = (): Record<Lane, number> => ({ picking: 0, chords: 0, changes: 0, rhythm: 0, theory: 0, songs: 0 });

/** Every routine the player has had, the active one first: one order so Overview and History resolve a task the same way. */
export function routineVersions(s: LibraryState): Routine[] {
  const routines = [...s.routines].sort((a, b) => Number(b.id === s.active) - Number(a.id === s.active));
  return [...routines, ...s.history.map((v) => v.routine)];
}

/** Every task the player has had, the active routine first, so a deleted task still has a length and a lane; then Any drill's. */
export function taskIndex(s: LibraryState): Map<string, { task: Task; routine: string }> {
  const index = new Map<string, { task: Task; routine: string }>();
  for (const r of routineVersions(s)) {
    for (const t of r.tasks) if (!index.has(t.id)) index.set(t.id, { task: t, routine: r.name });
  }
  for (const { kind } of DRILLS) {
    const t = freeTask(freeTaskId(kind));
    if (t) index.set(t.id, { task: t, routine: 'Any drill' });
  }
  return index;
}

/** A day's shade by its minutes: any tick lights it, and the steps are ten-minute bands up to half an hour. */
const shade = (seconds: number): 1 | 2 | 3 | 4 => (seconds < 600 ? 1 : seconds < 1200 ? 2 : seconds < 1800 ? 3 : 4);

/** The pair as its rows name it, and a key that treats D↔A and A↔D as the same pair. */
const pairOf = (t: Task) => (t.chords?.length === 2 ? { name: t.chords.join('↔'), key: [...t.chords].sort().join('|') } : null);

/**
 * The module someone is at: the latest one teaching a chord their routine uses or they know. Known
 * chords count so that marking a module known in Journey moves them there. Null when neither names a
 * course chord, so Journey can ask instead of guessing Module 1.
 */
export function placeOf(s: LibraryState): number | null {
  const held = [...(activeRoutine(s)?.chords ?? []), ...knownChordsOf(s)];
  return held.some(taught) ? moduleForChords(held) : null;
}

export function progressView(s: LibraryState, now: Date): ProgressView {
  const index = taskIndex(s);
  const today = dateKey(now);
  const practised = practisedDays(s);
  const days = [...s.days.values()].filter((d) => d.date <= today && Object.keys(d.marks).length > 0).sort((a, b) => a.date.localeCompare(b.date));

  // Marks keep the length they were ticked at; older ones fall back to the task's length.
  const byLane = new Map<string, Record<Lane, number>>();
  for (const d of days) {
    const lanes = zero();
    for (const [id, m] of marksOf(d)) {
      const t = index.get(id)?.task;
      const seconds = m.seconds ?? t?.seconds ?? 0;
      lanes[t ? drillOf(t.drill).lane : 'picking'] += seconds;
    }
    byLane.set(d.date, lanes);
  }
  const total = (date: string) => Object.values(byLane.get(date) ?? zero()).reduce((a, b) => a + b, 0);

  const month = today.slice(0, 7);
  const all = days.reduce((sum, d) => sum + total(d.date), 0);

  const sinceMonday = (now.getDay() + 6) % 7;
  const first = daysBefore(now, sinceMonday + (HEAT_WEEKS - 1) * 7);
  const heat: ProgressView['heat'] = [];
  const months: ProgressView['months'] = [];
  let heatPractised = 0;
  // Days before the first practice aren't days missed, so the count starts there.
  const start = days[0]?.date ?? '';
  let heatOf = 0;
  for (let i = 0; i < HEAT_WEEKS * 7; i++) {
    const day = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i);
    const date = dateKey(day);
    if (day.getDate() === 1 && date <= today) months.push({ date, col: Math.floor(i / 7) });
    if (date >= start && date <= today) heatOf++;
    if (date > today) heat.push(null);
    else if (!practised.has(date)) heat.push(0);
    else {
      heatPractised++;
      heat.push(shade(total(date)));
    }
  }
  // Each month is named at the week holding its 1st; the opening month only when that leaves it room.
  if ((months[0]?.col ?? HEAT_WEEKS) >= 3) months.unshift({ date: dateKey(first), col: 0 });

  const thisWeek = Array.from({ length: 7 }, (_, i) => {
    const date = dateKey(daysBefore(now, sinceMonday - i));
    return { date, lanes: date <= today ? (byLane.get(date) ?? null) : null };
  });

  // One-Minute Changes: one row per pair, its result per day (the better one when two tasks share a pair).
  const pairs = new Map<string, { name: string; perDay: Map<string, { value: number; clean: number | null }>; current: boolean; routine: string; order: number }>();
  const active = activeRoutine(s);
  const order = new Map(active?.tasks.map((t, i) => [t.id, i]) ?? []);
  for (const d of days) {
    for (const [id, m] of marksOf(d)) {
      const hit = index.get(id);
      const pair = hit && hit.task.drill === 'changes' ? pairOf(hit.task) : null;
      if (!hit || !pair || m.score?.value === undefined || (m.score.unit !== 'clean' && m.score.unit !== '/min')) continue;
      const row = pairs.get(pair.key) ?? { name: pair.name, perDay: new Map<string, { value: number; clean: number | null }>(), current: false, routine: hit.routine, order: Infinity };
      if (m.score.value >= (row.perDay.get(d.date)?.value ?? 0)) row.perDay.set(d.date, { value: m.score.value, clean: splitReps(m.score.reps)?.clean ?? null });
      pairs.set(pair.key, row);
    }
  }
  for (const t of active?.tasks ?? []) {
    const p = t.drill === 'changes' ? pairOf(t) : null;
    const row = p && pairs.get(p.key);
    const i = order.get(t.id) ?? Infinity;
    if (row && i < row.order) Object.assign(row, { current: true, name: p.name, order: i });
  }
  const weekAgo = dateKey(daysBefore(now, 6));
  const rows = [...pairs.values()].map((r) => {
    const results = [...r.perDay.entries()];
    const best = Math.max(...results.map(([, v]) => v.value));
    const [bestOn = null, top] = results.findLast(([, v]) => v.value === best) ?? [];
    const last = results.slice(-10).map(([, v]) => v);
    return { ...r, best, bestOn: bestOn && bestOn >= weekAgo ? bestOn : null, series: last.map((v) => v.value), clean: last.map((v) => v.clean), bestClean: top?.clean ?? null };
  });

  const module = placeOf(s);
  return {
    since: days[0]?.date ?? null,
    streak: streak(practised, now),
    best: bestStreak(practised),
    seconds: { all, month: days.filter((d) => d.date.startsWith(month)).reduce((sum, d) => sum + total(d.date), 0) },
    average: days.length ? Math.round(all / 60 / days.length) : 0,
    heat,
    heatDays: { practised: heatPractised, of: heatOf },
    months,
    week: thisWeek,
    changes: rows.filter((r) => r.current).sort((a, b) => a.order - b.order).map(({ name, best, bestOn, series, clean, bestClean }) => ({ pair: name, best, bestOn, series, clean, bestClean })),
    oldChanges: rows.filter((r) => !r.current).sort((a, b) => b.best - a.best).slice(0, 3).map(({ name, best, routine }) => ({ pair: name, best, routine })),
    journey: MODULES.map((m) => ({ n: m.n, title: m.title, state: module === null ? 'locked' : m.n < module ? 'done' : m.n === module ? 'now' : 'locked' })),
  };
}
