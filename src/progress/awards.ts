import { marksOf } from '../store/freeDrills';
import { unitWord } from '../store/reps';
import type { LibraryState } from '../store/library';
import { dateKey, dayOfKey, drillOf, type Lane, type Task } from '../store/model';
import { taskIndex } from './derive';

/**
 * Points and awards, all replayed from the day logs, so nothing is stored and nothing can drift from
 * the practice it counts. Points come only from what the app heard or timed, new bests and the
 * streak; a tick on the player's word counts least.
 */
export type Source = 'heard' | 'reps' | 'timed' | 'bests' | 'streak' | 'word';
export const SOURCES: readonly Source[] = ['heard', 'reps', 'timed', 'bests', 'streak', 'word'];

const MEASURED = 3;
const BEST = 5;
const STREAK_DAY = 1;
const TICK = 1;
/** The one-minute changes gate: clean changes a minute that count as past it. */
export const GATE = 30;
/** "Every open chord": the open shapes the detector knows. */
const OPEN = ['A', 'Am', 'C', 'D', 'Dm', 'E', 'Em', 'G'];

/** Points at which `level` starts: 7.5·L^1.5, so level 1 is 8 points and each level asks a little more. */
export const levelStart = (level: number) => Math.round(7.5 * level ** 1.5);

export type AwardId = 'first' | 'beat' | 'week' | 'month' | 'fifty' | 'gate' | 'pairs' | 'open' | 'back' | 'hundred' | 'hour';
/** What earned it, shown as evidence rather than a sentence: an optional chip, the number, and what the number is. */
type Proof = { chip?: string; value?: number; after?: string; target?: number };
export type Award = {
  id: AwardId;
  title: string;
  /** Shown as "?" until earned. */
  hidden: boolean;
  have: number;
  need: number;
  /** The day it was earned, or null. */
  on: string | null;
  proof: Proof;
  /** For one in reach: how close, as a line ("G↔D 28 of 30"). */
  near: string;
};
export type PointsDay = { date: string; total: number; parts: Record<Source, number> };
export type AwardsView = {
  points: number;
  level: number;
  /** Points into this level and the level's span. */
  into: number;
  span: number;
  bySource: Record<Source, number>;
  /** Practised days, newest first. */
  days: PointsDay[];
  earned: Award[];
  inReach: Award[];
  later: Award[];
};

const LANE_SOURCE: Partial<Record<Lane, Source>> = { changes: 'reps', rhythm: 'timed' };
const zero = (): Record<Source, number> => ({ heard: 0, reps: 0, timed: 0, bests: 0, streak: 0, word: 0 });
const gap = (a: string, b: string) => Math.round((dayOfKey(b).getTime() - dayOfKey(a).getTime()) / 86_400_000);
const month = new Intl.DateTimeFormat('en-GB', { month: 'short' });
/** A one-minute changes count, as the drill writes it ('/min'; older logs and fixtures say 'clean'). The mark's own length wins over the task's, so editing a task later can't take a gate back. */
export const perMinute = (t: Task | undefined, m: { seconds?: number; score?: { unit?: string } }) =>
  (!t || t.drill === 'changes') && (m.score?.unit === '/min' || (m.score?.unit === 'clean' && (m.seconds ?? t?.seconds) === 60));
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const pairName = (t: Task) => (t.chords?.length === 2 ? t.chords.join('↔') : t.title);
const pairKey = (t: Task) => [...(t.chords ?? [t.title])].sort().join('|');

export function awardsView(s: LibraryState, now: Date): AwardsView {
  const index = taskIndex(s);
  const today = dateKey(now);
  // Imported logs can carry a bad key; skipping that day beats throwing on the whole screen.
  const logs = [...s.days.values()].filter((d) => DAY.test(d.date) && d.date <= today && Object.keys(d.marks).length > 0).sort((a, b) => a.date.localeCompare(b.date));

  const bySource = zero();
  const days: PointsDay[] = [];
  const on = new Map<AwardId, string>();
  const proof = new Map<AwardId, Proof>();
  const earn = (id: AwardId, date: string, p: Proof) => {
    if (on.has(id)) return;
    on.set(id, date);
    proof.set(id, p);
  };

  const top = new Map<string, number>();
  /** The best per-minute count per pair, for the gate awards. */
  const pairs = new Map<string, { name: string; best: number }>();
  const chords = new Set<string>();
  const perMonth = new Map<string, number>();
  let run = 0;
  let longest = 0;
  let prev: string | null = null;
  let biggestDay = 0;

  logs.forEach((d, n) => {
    const parts = zero();
    let seconds = 0;
    for (const [id, m] of marksOf(d).sort(([, a], [, b]) => a.at - b.at)) {
      const t = index.get(id)?.task;
      // Only time the app measured counts toward the hour; a tick on a long task isn't an hour played.
      seconds += m.seconds ?? 0;
      const value = m.score?.value;
      if (value === undefined || !Number.isFinite(value)) {
        parts.word += TICK;
      } else {
        parts[(t && LANE_SOURCE[drillOf(t.drill).lane]) ?? 'heard'] += MEASURED;
        const key = `${id}|${m.score?.unit ?? ''}`;
        const was = top.get(key);
        if (was !== undefined && value > was) {
          parts.bests += BEST;
          earn('beat', d.date, { chip: t ? pairName(t) : undefined, value, after: `${unitWord(m.score?.unit, m.score?.reps) ?? ''} from ${was}`.trim() });
        }
        top.set(key, Math.max(value, was ?? value));
        for (const c of t?.chords ?? []) chords.add(c);
        if (perMinute(t, m)) {
          // A deleted task still holds the gate it passed, but it can't be named or matched to a live pair.
          if (value >= GATE) earn('gate', d.date, { chip: t ? pairName(t) : undefined, value, target: GATE });
          if (t) {
            const k = pairKey(t);
            const p = pairs.get(k) ?? { name: pairName(t), best: 0 };
            p.best = Math.max(p.best, value);
            pairs.set(k, p);
          }
        }
      }
      earn('first', d.date, t ? { chip: t.title } : {});
    }

    run = prev && gap(prev, d.date) === 1 ? run + 1 : 1;
    if (run > 1) parts.streak += STREAK_DAY;
    longest = Math.max(longest, run);
    if (prev && gap(prev, d.date) > 7) earn('back', d.date, { value: gap(prev, d.date) - 1, after: 'days away' });
    prev = d.date;
    const ym = d.date.slice(0, 7);
    perMonth.set(ym, (perMonth.get(ym) ?? 0) + 1);
    biggestDay = Math.max(biggestDay, seconds);

    if (run >= 7) earn('week', d.date, { value: 7, after: 'days running' });
    if ((perMonth.get(ym) ?? 0) >= 20) earn('month', d.date, { value: 20, after: `days in ${month.format(dayOfKey(d.date))}` });
    if (n + 1 >= 50) earn('fifty', d.date, { value: 50, after: 'days' });
    if (n + 1 >= 100) earn('hundred', d.date, { value: 100, after: 'days' });
    if (seconds >= 3600) earn('hour', d.date, { value: Math.round(seconds / 60), after: 'min in a day' });
    if ([...pairs.values()].filter((p) => p.best >= GATE).length >= 5) earn('pairs', d.date, { value: 5, after: 'pairs at 30' });
    if (OPEN.every((c) => chords.has(c))) earn('open', d.date, { value: OPEN.length, after: 'chords' });

    const total = SOURCES.reduce((sum, k) => sum + parts[k], 0);
    SOURCES.forEach((k) => (bySource[k] += parts[k]));
    days.push({ date: d.date, total, parts });
  });

  const past = [...pairs.values()].filter((p) => p.best >= GATE).length;
  const under = [...pairs.values()].filter((p) => p.best < GATE).sort((a, b) => b.best - a.best)[0];
  const missing = OPEN.filter((c) => !chords.has(c));
  const thisMonth = perMonth.get(today.slice(0, 7)) ?? 0;
  const days0 = logs.length;
  const catalog: Omit<Award, 'on' | 'proof'>[] = [
    { id: 'first', title: 'First one down', hidden: false, have: Math.min(1, days0), need: 1, near: '' },
    { id: 'beat', title: 'Beat your own number', hidden: false, have: 0, need: 1, near: '' },
    { id: 'week', title: 'Seven days running', hidden: false, have: Math.min(7, longest), need: 7, near: longest ? `${longest}-day best` : '' },
    { id: 'month', title: 'Twenty days in a month', hidden: false, have: Math.min(20, thisMonth), need: 20, near: thisMonth ? `${thisMonth} this month` : '' },
    { id: 'fifty', title: 'Fifty days in', hidden: false, have: Math.min(50, days0), need: 50, near: '' },
    { id: 'gate', title: 'Through the gate', hidden: false, have: past ? GATE : (under?.best ?? 0), need: GATE, near: under ? `${under.name} ${under.best} of ${GATE}` : '' },
    { id: 'pairs', title: 'Five pairs past the gate', hidden: false, have: Math.min(5, past), need: 5, near: under ? `${under.name} ${under.best} of ${GATE}` : '' },
    { id: 'open', title: 'Every open chord', hidden: false, have: OPEN.length - missing.length, need: OPEN.length, near: missing.length ? `${missing.join(', ')} to go` : '' },
    { id: 'back', title: 'Back at it', hidden: false, have: 0, need: 1, near: '' },
    { id: 'hundred', title: 'A hundred days in', hidden: true, have: Math.min(100, days0), need: 100, near: '' },
    { id: 'hour', title: 'An hour in one day', hidden: true, have: Math.min(60, Math.floor(biggestDay / 60)), need: 60, near: '' },
  ];
  const all: Award[] = catalog.map((a) => ({ ...a, have: on.has(a.id) ? a.need : a.have, on: on.get(a.id) ?? null, proof: proof.get(a.id) ?? {} }));

  const earned = all.filter((a) => a.on).sort((a, b) => (a.on ?? '').localeCompare(b.on ?? ''));
  // In reach: the two closest unearned, visible awards; before any practice, the first two to aim at.
  const open = all.filter((a) => !a.on && !a.hidden);
  const started = open.filter((a) => a.have > 0).sort((a, b) => b.have / b.need - a.have / a.need);
  const starters = open.filter((a) => a.id === 'first' || a.id === 'week');
  const inReach = (started.length ? started : starters.length ? starters : open).slice(0, 2);
  const later = all.filter((a) => !a.on && !inReach.includes(a));

  const points = bySource.heard + bySource.reps + bySource.timed + bySource.bests + bySource.streak + bySource.word;
  let level = 0;
  while (levelStart(level + 1) <= points) level++;
  const from = level ? levelStart(level) : 0;
  return { points, level, into: points - from, span: levelStart(level + 1) - from, bySource, days: days.reverse(), earned, inReach, later };
}
