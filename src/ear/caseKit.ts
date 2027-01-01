// What the cases are built from: notes, a seeded chance, a pretend player and a pretend room.
// Shared word for word by Daily Fret and Arpely, where it is the top of cases.ts: here a file has a length limit.
import { questionAt, type IntervalId, type Question } from './notes';
import { LEARN_LEVELS, addRuns, songFor, standing, today, type EarLog, type EarRun, type Part } from './path';
import type { EarIo, Ears, Sound } from './stage';
import { Turn, type Held } from './turn';

export function same(got: unknown, want: unknown, what = ''): void {
  const [a, b] = [JSON.stringify(got), JSON.stringify(want)];
  if (a !== b) throw new Error(`${what} got ${a}, wanted ${b}`);
}
export const ok = (is: boolean, what: string) => { if (!is) throw new Error(what); };

export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

export const C3: Question = questionAt('P5', { string: 5, fret: 3 });
export const voice = (midi: number, sec = 0.6): Held => ({ midi, sec, voice: 0.95 });
export const string = (midi: number, sec = 0.4): Held => ({ midi, sec, voice: 0.03 });
export function turn(q: Question, ...notes: Held[]): Turn {
  const t = new Turn(q);
  for (const n of notes) t.hear(n);
  return t;
}

export const DAY = 86_400_000, MONDAY = new Date(2026, 0, 5, 18).getTime();
/** Somebody practising ten minutes on weekdays. `skill` is the chance of a right answer after so many sets. */
export function simulate(days: number, skill: (sets: number, kind: string) => number, seed = 1, off: (day: number) => boolean = () => false) {
  const rng = seeded(seed);
  let log: EarLog = {}, sets = 0;
  const diary: { day: number; what: string; share: number }[] = [];
  for (let day = 0; day < days; day++) {
    if (day % 7 > 4 || off(day)) continue;
    let at = MONDAY + day * DAY;
    for (const part of today(log, at, 600)) {
      at += 300_000;
      const asked = part.kind === 'test' ? 20 : part.kind === 'learn' ? 8 : part.kind === 'tell' ? 10 : 1;
      const p = skill(sets, part.kind);
      const right = Array.from({ length: asked }, () => rng() < p).filter(Boolean).length;
      const run: EarRun = { at, kind: part.kind, on: part.on, level: part.level, right, asked, tune: part.tune, place: part.place, recall: part.recall };
      if (part.kind === 'note') Object.assign(run, { lo: 45, hi: 60 });
      if (part.kind === 'learn') run.song = songFor(standing(log, at), part.on!);
      if (part.kind === 'tell') Object.assign(run, { gut: Math.round(right * 0.7), mixed: Math.round((asked - right) * 0.7) });
      if (part.kind === 'test') Object.assign(run, { mixed: Math.round((asked - right) * 0.7) });
      if (part.kind !== 'tune' && part.kind !== 'about') sets++;
      log = addRuns(log, [run]);
      diary.push({ day, what: `${part.kind}${part.on ?? ''}${part.kind === 'learn' || part.kind === 'tell' ? part.level : ''}${part.tune ?? ''}${part.place ?? ''}`, share: right / asked });
    }
  }
  return { diary, log, end: standing(log, MONDAY + days * DAY) };
}
export const QUICK = () => 0.95;
export const STEADY = (sets: number) => Math.min(0.93, 0.6 + sets * 0.02);
export const SLOW = (sets: number) => Math.min(0.85, 0.35 + sets * 0.012);

export const learned = (on: IntervalId, days: number, from = MONDAY, share = 1): EarRun[] =>
  Array.from({ length: days }, (_, d) => ({ at: from + d * DAY, kind: 'learn' as const, on, level: Math.min(d, LEARN_LEVELS - 1), right: Math.round(8 * share), asked: 8, song: 'twinkle' }));
export const START: EarRun[] = [{ at: MONDAY - 2000, kind: 'about' }, { at: MONDAY - 1000, kind: 'note', lo: 43, hi: 60 }];
export const at = (...runs: EarRun[]) => standing(addRuns({}, runs), runs.at(-1)!.at + 1000);

/** The app's side, on a clock that only moves when told to. */
export function room(mic = true) {
  let now = 0, ears: Ears = {}, due: { at: number; fn: () => void }[] = [];
  const played: { at: number; notes: readonly Sound[] }[] = [];
  const io: EarIo = {
    play: (notes) => { played.push({ at: now, notes }); return Math.max(...notes.map((n) => n.at + n.sec)); },
    stop: () => {},
    listen: mic ? (e) => { ears = e; return () => { ears = {}; }; } : null,
    rng: seeded(3),
    later: (fn, sec) => { const t = { at: now + sec, fn }; due.push(t); return () => { due = due.filter((d) => d !== t); }; },
  };
  const wait = (sec: number) => {
    const end = now + sec;
    for (;;) {
      const next = due.filter((d) => d.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      due = due.filter((d) => d !== next);
      now = next.at;
      next.fn();
    }
    now = end;
  };
  return { io, wait, played, sing: (midi: number, sec = 0.9) => ears.held?.(voice(midi, sec)), play: (midi: number, sec?: number) => ears.held?.(string(midi, sec)), pick: (midi: number) => ears.picked?.(midi) };
}
export const LEARN: Part = { kind: 'learn', on: 'P5', level: 0, seconds: 300, why: '' };

/** The step reached after 60 days of so few answers a day, all right. */
export function shortDays(asked: number): number {
  let log = addRuns({}, START);
  for (let day = 1; day <= 60; day++) {
    const part = today(log, MONDAY + day * DAY, 60)[0]!;
    const run = { at: MONDAY + day * DAY, level: part.level, right: asked, asked };
    log = addRuns(log, [part.kind === 'tune' ? { ...run, kind: 'tune', tune: part.tune!, place: part.place! } : { ...run, kind: part.kind as 'learn', on: part.on!, gut: asked, mixed: 0 }]);
  }
  return standing(log, MONDAY + 60 * DAY).step;
}
