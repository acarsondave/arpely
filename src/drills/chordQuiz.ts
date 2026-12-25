/* The ear quiz's questions: what kind of chord rang (major, minor, then
   7ths), and which chord follows C (from the chords the player knows, longer progressions later on). The
   items missed come back: a few questions later in the same round, and now and then in later rounds. */
import { shapeOf } from '../ui/Chord';

export type QuizKind = 'chordtype' | 'nextchord';

/** One question: the chords played in order, the answers offered, and the one that's right. */
export type Question = {
  /** What is asked about, the unit a miss is remembered by: a chord name. */
  item: string;
  play: string[];
  answers: string[];
  right: string;
};

const MAJORS = ['C', 'D', 'E', 'G', 'A'];
const MINORS = ['Am', 'Dm', 'Em'];
const SEVENTHS = ['E7', 'A7', 'D7', 'B7'];
/** The chords that follow C in its own key, in the order a player meets them: I-IV and I-V first. */
const IN_C = ['F', 'G', 'Am', 'Em', 'Dm'];
const HOME = 'C';

/** Chord type: major or minor, then 7ths. Next chord: two answers, then four, then C and one more first. */
const LEVELS: Record<QuizKind, number> = { chordtype: 2, nextchord: 3 };

export const typeOf = (chord: string) => (chord.endsWith('7') ? '7th' : chord.endsWith('m') ? 'Minor' : 'Major');

/**
 * The chords after C a player is asked about: the ones in C they know, in learning order. Fewer than two
 * known can't make a question, so it falls back to F and G, the first change anyone learns after C.
 */
export function nextPool(known: readonly string[] | null): string[] {
  const mine = IN_C.filter((c) => known?.includes(c));
  return mine.length >= 2 ? mine : IN_C.slice(0, 2);
}

/** The items a level asks about, and its answers. */
export function levelOf(kind: QuizKind, at: number, known: readonly string[] | null): { items: string[]; answers: string[] } {
  if (kind === 'chordtype') return at === 0 ? { items: [...MAJORS, ...MINORS], answers: ['Major', 'Minor'] } : { items: [...MAJORS, ...MINORS, ...SEVENTHS], answers: ['Major', 'Minor', '7th'] };
  const pool = nextPool(known).slice(0, at === 0 ? 2 : 4);
  return { items: pool, answers: pool };
}

/** Where the player stands on a kind: the level, right answers in a row on it, and the items still missed. */
export type QuizStanding = { at: number; pips: number; missed: string[] };
export const START: QuizStanding = { at: 0, pips: 0, missed: [] };
/** Five right in a row raise the level: with two answers, three in a row is too easy to guess. */
const RIGHT_TO_RAISE = 5;
const WRONG_TO_EASE = 2;
/** Missed items kept across rounds, newest last; older ones drop off. */
const MISSED_MAX = 8;
/** A missed item comes back after this many other questions. */
export const AGAIN_AFTER = 2;
/** How often a question is drawn from the items missed in earlier rounds. */
const REVISIT = 0.35;

/** The standing after one answer; `wrongs` is the wrong answers in a row before it, kept by the caller. */
export function answerStep(s: QuizStanding, kind: QuizKind, wrongs: number, item: string, ok: boolean): { standing: QuizStanding; wrongs: number } {
  const missed = ok ? s.missed.filter((m) => m !== item) : [...s.missed.filter((m) => m !== item), item].slice(-MISSED_MAX);
  if (ok) {
    const up = s.pips + 1 >= RIGHT_TO_RAISE && s.at < LEVELS[kind] - 1;
    return { standing: up ? { at: s.at + 1, pips: 0, missed } : { at: s.at, pips: Math.min(RIGHT_TO_RAISE, s.pips + 1), missed }, wrongs: 0 };
  }
  if (wrongs + 1 < WRONG_TO_EASE || s.at === 0) return { standing: { at: s.at, pips: 0, missed }, wrongs: s.at === 0 ? 0 : wrongs + 1 };
  return { standing: { at: s.at - 1, pips: 0, missed }, wrongs: 0 };
}

/** A missed item queued to come back at question `due` of the round. */
export type Again = { item: string; due: number };

/**
 * The next question: a missed item whose turn has come, else now and then one missed in an earlier round,
 * else any item of the level, never the one just asked. `n` is the question's number in the round.
 */
export function nextQuestion(kind: QuizKind, s: QuizStanding, known: readonly string[] | null, n: number, again: readonly Again[], last: string | null, rand: () => number = Math.random): { q: Question; again: Again[] } {
  const { items, answers } = levelOf(kind, s.at, known);
  const due = again.find((a) => a.due <= n && items.includes(a.item));
  const rest = again.filter((a) => a !== due && items.includes(a.item));
  const old = s.missed.filter((m) => items.includes(m) && m !== last && !rest.some((a) => a.item === m));
  const fresh = items.filter((i) => i !== last);
  const pick = (from: readonly string[]) => from[Math.floor(rand() * from.length)] ?? (from[0] as string);
  const item = due ? due.item : old.length && rand() < REVISIT ? pick(old) : pick(fresh.length ? fresh : items);
  return { q: question(kind, s.at, item, answers, rand), again: rest };
}

function question(kind: QuizKind, at: number, item: string, answers: string[], rand: () => number): Question {
  if (kind === 'chordtype') return { item, play: [item], answers, right: typeOf(item) };
  // The last level plays one more chord between C and the one asked, a three-chord progression.
  const others = answers.filter((a) => a !== item);
  const between = at >= 2 && others.length ? [others[Math.floor(rand() * others.length)] as string] : [];
  return { item, play: [HOME, ...between, item], answers, right: item };
}

/** A stored standing read back for a kind, or the start when it's missing or malformed. */
export function asQuizStanding(v: unknown, kind: QuizKind): QuizStanding {
  const { at, pips, missed } = ((v ?? {}) as Record<string, unknown>)[kind] as { at?: unknown; pips?: unknown; missed?: unknown } ?? {};
  const ok = typeof at === 'number' && typeof pips === 'number' && Number.isInteger(at) && Number.isInteger(pips) && at >= 0 && at < LEVELS[kind] && pips >= 0 && pips <= RIGHT_TO_RAISE;
  if (!ok) return START;
  return { at, pips, missed: Array.isArray(missed) ? missed.filter((m): m is string => typeof m === 'string').slice(-MISSED_MAX) : [] };
}

/** Open strings, low E to high e, as MIDI notes. */
const OPEN = [40, 45, 50, 55, 59, 64];

/** A chord's open-position shape as the MIDI note on each string, null where it's muted. */
export function voicing(chord: string): (number | null)[] {
  const shape = shapeOf(chord);
  if (!shape) throw new Error(`No shape for "${chord}" to play`);
  return [...shape].map((f, i) => (f === 'x' ? null : (OPEN[i] as number) + Number(f)));
}
