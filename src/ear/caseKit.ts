// What the cases are built from: notes, a seeded chance and a pretend player.
// Shared word for word by Daily Fret and Arpely, where it is the top of cases.ts: here a file has a length limit.
import { questionAt, type IntervalId, type Question } from './notes';
import { LEARN_LEVELS, addRuns, songFor, standing, today, type EarLog, type EarRun } from './path';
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
      const run: EarRun = { at, kind: part.kind, on: part.on, level: part.level, right, asked, tune: part.tune, place: part.place };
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
