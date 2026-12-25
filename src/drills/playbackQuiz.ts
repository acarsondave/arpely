/**
 * Play it back as a quiz: Arpely plays a short phrase, the player plays it back, and each note heard is
 * judged against the phrase in order. Pitch is ear-engine's (heldNotes.ts reports only steady, in-tune notes,
 * guitar profile); this file decides order, octave and the level ladder. Rhythm isn't judged.
 */
import { openMidi, stringName } from './finderQuiz';

const NATURAL_PCS = [0, 2, 4, 5, 7, 9, 11];
const ALL_PCS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

export type Level = {
  notes: number;
  /** The first note is named and doesn't need playing. */
  startGiven: boolean;
  /** The right note in another octave counts. Off, it is a near miss: right note, wrong octave. */
  anyOctave: boolean;
  /** Pitch classes the phrase draws from. */
  pcs: readonly number[];
  /** The widest step between two notes, in semitones. */
  maxStep: number;
};

/** Lowest first. Short and stepwise with the start given, then longer, wider and unanchored. */
export const LEVELS: readonly Level[] = [
  { notes: 2, startGiven: true, anyOctave: true, pcs: NATURAL_PCS, maxStep: 2 },
  { notes: 3, startGiven: true, anyOctave: true, pcs: NATURAL_PCS, maxStep: 2 },
  { notes: 4, startGiven: true, anyOctave: false, pcs: NATURAL_PCS, maxStep: 4 },
  { notes: 3, startGiven: false, anyOctave: false, pcs: NATURAL_PCS, maxStep: 4 },
  { notes: 4, startGiven: false, anyOctave: false, pcs: NATURAL_PCS, maxStep: 5 },
  { notes: 5, startGiven: false, anyOctave: false, pcs: ALL_PCS, maxStep: 5 },
  { notes: 6, startGiven: false, anyOctave: false, pcs: ALL_PCS, maxStep: 7 },
];

/** First position: low E open to the high E's fifth fret. Every note but the top A has a fret 0-4 somewhere. */
const LOW = 40;
const HIGH = 69;
/** Phrases sit in the middle of that, where they are easy to hear and to find. */
const START_LOW = 48;
const START_HIGH = 64;

/**
 * A phrase for a level. Consecutive notes never repeat: the listener reports a ringing note once, so a
 * repeat would need a clean stop between the two to be heard. `rand` is injectable so tests can pin it.
 */
export function makePhrase(level: Level, rand: () => number = Math.random): number[] {
  const inKey = (m: number) => level.pcs.includes(((m % 12) + 12) % 12);
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length) % xs.length] as T;
  const starts = range(START_LOW, START_HIGH).filter(inKey);
  const out = [pick(starts)];
  while (out.length < level.notes) {
    const prev = out[out.length - 1] as number;
    const steps = range(Math.max(LOW, prev - level.maxStep), Math.min(HIGH, prev + level.maxStep)).filter((m) => m !== prev && inKey(m));
    out.push(pick(steps));
  }
  return out;
}

function range(lo: number, hi: number): number[] {
  return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
}

/** Where a heard note leaves a phrase. `at` is the next note to play (index into the phrase). */
export type Heard =
  | { kind: 'ok'; at: number; done: boolean }
  | { kind: 'near'; at: number; heard: number; dir: 'up' | 'down' }
  | { kind: 'miss'; at: number; heard: number }
  | { kind: 'ignored'; at: number };

/** The first note to play: the given start is already sounding in the player's head. */
export const firstToPlay = (level: Level) => (level.startGiven ? 1 : 0);

/**
 * Judges one heard note against the phrase at `at`. The given start played again first is let pass (many
 * players play it to find their place).
 */
export function judge(phrase: readonly number[], level: Level, at: number, heard: number): Heard {
  const want = phrase[at];
  if (want === undefined) return { kind: 'ignored', at };
  if (level.startGiven && at === 1 && heard !== want && (heard === phrase[0] || (level.anyOctave && (((heard - (phrase[0] as number)) % 12) + 12) % 12 === 0))) return { kind: 'ignored', at };
  const samePc = (((heard - want) % 12) + 12) % 12 === 0;
  if (heard === want || (samePc && level.anyOctave)) return { kind: 'ok', at: at + 1, done: at + 1 >= phrase.length };
  if (samePc) return { kind: 'near', at, heard, dir: heard > want ? 'up' : 'down' };
  return { kind: 'miss', at, heard };
}

/**
 * A note credited this far off its semitone or more is named as a tip with the verdict: the listener
 * credits up to ±40 cents, more on a guitar that is off as a whole, and a fretted note that far off is mostly a string out of tune.
 */
const TIP_CENTS = 20;

/** An off-pitch note: where it sits in the phrase and how far off its semitone it rang, in cents (minus is flat). */
export type Off = { i: number; cents: number };

/**
 * The worse of two off notes, keeping only notes past the tip line. Only a note played in the phrase's own
 * octave is kept: one credited an octave away was played somewhere other than the fingering shown, so its string is unknown.
 */
export function worseOff(was: Off | undefined, phrase: readonly number[], i: number, midi: number, cents: number): Off | undefined {
  if (phrase[i] !== midi || Math.abs(cents) < TIP_CENTS || (was && Math.abs(was.cents) >= Math.abs(cents))) return was;
  return { i, cents };
}

/** The tip for an off note: the string the phrase fingers it on, and how far off. */
export function offBy(phrase: readonly number[], off: Off) {
  const at = fingering(phrase)[off.i];
  if (!at) throw new Error(`playback: no note ${off.i} in a ${phrase.length}-note phrase`);
  return { string: stringName(at.s), cents: Math.abs(off.cents), way: off.cents < 0 ? 'flat' : 'sharp' };
}

/** Three clean phrases in a row raise the level; two misses in a row ease it off one. A phrase misses once, however many tries it takes. */
export const CLEAN_TO_RAISE = 3;
const MISSES_TO_EASE = 2;

/** Where the player stands: the level (index into LEVELS) and the clean phrases in a row on it. */
export type Standing = { at: number; pips: number };
const START: Standing = { at: 0, pips: 0 };

/** The run's step after one phrase. `misses` is the misses in a row before it, kept by the caller. */
export function step(s: Standing, misses: number, clean: boolean): { standing: Standing; misses: number; moved: 'up' | 'down' | null } {
  if (clean) {
    if (s.pips + 1 < CLEAN_TO_RAISE || s.at >= LEVELS.length - 1) return { standing: { at: s.at, pips: Math.min(CLEAN_TO_RAISE, s.pips + 1) }, misses: 0, moved: null };
    return { standing: { at: s.at + 1, pips: 0 }, misses: 0, moved: 'up' };
  }
  if (misses + 1 < MISSES_TO_EASE) return { standing: { at: s.at, pips: 0 }, misses: misses + 1, moved: null };
  if (s.at === 0) return { standing: { at: 0, pips: 0 }, misses: 0, moved: null };
  return { standing: { at: s.at - 1, pips: 0 }, misses: 0, moved: 'down' };
}

/** A stored standing read back, or the start when it is missing or not one. */
export function asStanding(v: unknown): Standing {
  const { at, pips } = (v ?? {}) as { at?: unknown; pips?: unknown };
  if (typeof at === 'number' && typeof pips === 'number' && Number.isInteger(at) && Number.isInteger(pips) && at >= 0 && at < LEVELS.length && pips >= 0 && pips <= CLEAN_TO_RAISE) return { at, pips };
  return START;
}

/** Where Show me puts each note: frets 0-4, staying on the string of the note before where it can. */
export function fingering(phrase: readonly number[]): { s: number; f: number }[] {
  let last = -1;
  return phrase.map((midi) => {
    const options = [0, 1, 2, 3, 4, 5].map((s) => ({ s, f: midi - openMidi(s) })).filter((o) => o.f >= 0 && o.f <= 4);
    const pick = options.find((o) => o.s === last) ?? options.sort((a, b) => Math.abs(a.s - last) - Math.abs(b.s - last) || a.f - b.f)[0] ?? { s: 0, f: Math.max(0, midi - openMidi(0)) };
    last = pick.s;
    return pick;
  });
}

