/**
 * Interval ear as questions: two notes, up, down or together, and the interval between them to name
 * (or, singing, the second note to sing). The set is the first grade's: the perfect fourth, the
 * perfect fifth and the octave.
 */

export const INTERVALS = [
  { id: 'P4', name: 'Perfect 4th', semis: 5 },
  { id: 'P5', name: 'Perfect 5th', semis: 7 },
  { id: 'P8', name: 'Octave', semis: 12 },
] as const;
export type IntervalId = (typeof INTERVALS)[number]['id'];
export type Way = 'up' | 'down' | 'together';

export type EarConfig = { answer: 'name' | 'sing'; intervals: IntervalId[]; ways: Way[] };
/** The setup as it opens: name it, all three intervals, up and together. */
export const EAR_START: EarConfig = { answer: 'name', intervals: ['P4', 'P5', 'P8'], ways: ['up', 'together'] };

const WAYS: readonly Way[] = ['up', 'down', 'together'];

/** A stored setup read back: unknown intervals and ways are dropped, and anything not a setup is the start. */
export function asEarConfig(v: unknown): EarConfig {
  const { answer, intervals, ways } = (v ?? {}) as { answer?: unknown; intervals?: unknown; ways?: unknown };
  if ((answer !== 'name' && answer !== 'sing') || !Array.isArray(intervals) || !Array.isArray(ways)) return EAR_START;
  return {
    answer,
    intervals: INTERVALS.map((i) => i.id).filter((id) => intervals.includes(id)),
    ways: WAYS.filter((w) => ways.includes(w)),
  };
}

/** `low` is the lower note; `first` is the one heard first (both at once when together). */
export type EarQuestion = { id: IntervalId; way: Way; low: number; semis: number };

export const semisOf = (id: IntervalId) => (INTERVALS.find((i) => i.id === id) ?? INTERVALS[0]).semis;
export const nameOf = (id: IntervalId) => (INTERVALS.find((i) => i.id === id) ?? INTERVALS[0]).name;
export const firstNote = (q: EarQuestion) => (q.way === 'down' ? q.low + q.semis : q.low);
export const secondNote = (q: EarQuestion) => (q.way === 'down' ? q.low : q.low + q.semis);

/** Roots from C3 to C4: guitar register, and an octave above still sits inside a voice's reach. */
export const LOW_FROM = 48;
const LOW_SPAN = 13;

/** What a config asks for once the answer mode's locks are taken out; either may be empty (the setup refuses that). */
export function picked(c: EarConfig): { intervals: IntervalId[]; ways: Way[] } {
  const sing = c.answer === 'sing';
  return { intervals: c.intervals.filter((i) => !(sing && i === 'P8')), ways: c.ways.filter((w) => !(sing && w === 'together')) };
}

/**
 * Singing leaves out the octave (the same note sung higher) and "together" (a voice can't answer
 * two notes at once). A config left with nothing falls back to the starting set, never to an empty quiz.
 */
export function playable(c: EarConfig): { intervals: IntervalId[]; ways: Way[] } {
  const { intervals, ways } = picked(c);
  const sing = c.answer === 'sing';
  return {
    intervals: intervals.length ? intervals : sing ? ['P4', 'P5'] : EAR_START.intervals,
    ways: ways.length ? ways : ['up'],
  };
}

/** The next question, never the same interval the same way from the same note twice running. `rand` is injectable for tests. */
export function nextEar(c: EarConfig, prev: EarQuestion | null, rand: () => number = Math.random): EarQuestion {
  const { intervals, ways } = playable(c);
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length) % xs.length] as T;
  for (;;) {
    const id = pick(intervals);
    const q: EarQuestion = { id, way: pick(ways), low: LOW_FROM + Math.floor(rand() * LOW_SPAN) % LOW_SPAN, semis: semisOf(id) };
    if (!prev || q.id !== prev.id || q.way !== prev.way || q.low !== prev.low) return q;
  }
}

/** The interval a sung note made, as a short name, for the struck-through verdict. */
const SHORT = ['P1', 'm2', 'M2', 'm3', 'M3', 'P4', 'TT', 'P5', 'm6', 'M6', 'm7', 'M7'];
export const shortName = (semis: number) => SHORT[((Math.round(semis) % 12) + 12) % 12] as string;
