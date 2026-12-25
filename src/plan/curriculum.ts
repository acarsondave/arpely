import { newId, type Task } from '../store/model';

type Module = {
  n: number;
  title: string;
  chords: readonly string[];
  /** The song the module is built toward, when the course names one, and its recording's length in seconds. */
  song?: { title: string; seconds: number };
};

/**
 * The beginner course's first grade as Arpely walks it: which chords each module puts under the
 * hand. Module numbers and chords follow the course order daily-fret derived from the published
 * lesson structure (D and A first, then E, Em and Am, Dm, C, G, then Fmaj7); the short titles are ours.
 */
const FIRST: Module = { n: 1, title: 'D, A and your first song', chords: ['D', 'A'] };

export const MODULES: readonly Module[] = [
  FIRST,
  { n: 2, title: 'E and the first changes', chords: ['E'] },
  { n: 3, title: 'Em, Am and up strums', chords: ['Em', 'Am'] },
  { n: 4, title: 'Dm, stretches and the metronome', chords: ['Dm'] },
  { n: 5, title: 'C and strumming patterns', chords: ['C'] },
  { n: 6, title: 'G, 6/8 and alternate picking', chords: ['G'] },
  // 2:21 is the length of the CCR recording.
  { n: 7, title: 'Fmaj7, air changes and dynamics', chords: ['Fmaj7'], song: { title: 'Bad Moon Rising', seconds: 141 } },
];

/** The chord chips onboarding offers: the course's chords plus the common sevenths and F. */
export const STARTER_CHORDS = ['E', 'A', 'D', 'G', 'C', 'Em', 'Am', 'Dm', 'E7', 'A7', 'D7', 'Fmaj7', 'F', 'B7'] as const;

export const moduleOf = (n: number) => MODULES.find((m) => m.n === n) ?? FIRST;

/**
 * Where someone starts: the latest module that introduces a chord they already play, so the first
 * plan practises what they hold before adding more. No known course chord starts at Module 1.
 */
export function moduleForChords(known: readonly string[]): number {
  const held = new Set(known);
  let at = 1;
  for (const m of MODULES) if (m.chords.some((c) => held.has(c))) at = m.n;
  return at;
}

/** Whether some module teaches the chord, so knowing it can place someone (moduleForChords). */
export const taught = (chord: string) => MODULES.some((m) => m.chords.includes(chord));

/** Every chord taught up to and including module `n`, in course order. */
export const chordsBy = (n: number) => MODULES.filter((m) => m.n <= n).flatMap((m) => m.chords);

const MIN = 60;

/** A module's one-minute changes: its new chords against the two before them. Module 1 pairs its own two. */
export function pairsFor(n: number): [string, string][] {
  const before = chordsBy(n - 1);
  if (before.length === 0) return [['D', 'A']];
  return moduleOf(n).chords.flatMap((c) => before.slice(-2).reverse().map((p): [string, string] => [p, c])).slice(0, 3);
}

/**
 * The first routine for a module: a picking warm-up, one-minute changes between the module's new
 * chords and the ones before them (one task per pair), strumming, the new shapes on their own, and
 * then the module's song played through, when it has one.
 */
export function starterPlan(n: number, id: () => string = newId): Task[] {
  const m = moduleOf(n);
  const pairs = pairsFor(n);
  return [
    { id: id(), title: 'Warm-up', drill: 'picking', seconds: 2 * MIN, note: '' },
    ...pairs.map(([a, b]): Task => ({ id: id(), title: `${a} ↔ ${b}`, drill: 'changes', seconds: MIN, note: '', group: `Module ${n} changes`, chords: [a, b] })),
    { id: id(), title: 'Down-up strum', drill: 'timing', seconds: 3 * MIN, note: '', tempo: 70 },
    { id: id(), title: 'Chord shapes', drill: 'trainer', seconds: 3 * MIN, note: '', chords: [...m.chords] },
    ...(m.song ? [{ id: id(), title: m.song.title, drill: 'song' as const, seconds: m.song.seconds, note: '' }] : []),
  ];
}
