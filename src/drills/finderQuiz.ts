/**
 * The note finder as questions: "find C on the A string", answered by playing the note (or tapping
 * the fret with the mic off). The rungs make a ladder: each
 * widens the neck it asks about, lowest first, and a player climbs it by clean runs.
 */

/** Note names round the octave from C, sharps as the neck labels them. */
const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'] as const;
const NATURAL_PCS = [0, 2, 4, 5, 7, 9, 11];
const ALL_PCS = NOTE_NAMES.map((_, i) => i);

/** Standard tuning, 1st string (high E) first, as the neck draws them top to bottom. */
export const STRINGS = [
  { name: 'E', midi: 64 },
  { name: 'B', midi: 59 },
  { name: 'G', midi: 55 },
  { name: 'D', midi: 50 },
  { name: 'A', midi: 45 },
  { name: 'E', midi: 40 },
] as const;
const ALL_STRINGS = [0, 1, 2, 3, 4, 5];
/** A string's open note. Strings are only ever named by an index into STRINGS. */
export const openMidi = (s: number) => (STRINGS[s] as (typeof STRINGS)[number]).midi;

export const noteName = (midi: number) => NOTE_NAMES[((midi % 12) + 12) % 12] as string;
/** The low and high E share a letter, so a prompt names them apart. */
export const stringName = (s: number) => (s === 5 ? 'low E' : s === 0 ? 'high E' : (STRINGS[s] as (typeof STRINGS)[number]).name);

export type Rung = {
  label: string;
  /** Pitch classes it may ask for. */
  notes: readonly number[];
  /** Strings it may name, 0 = high E. */
  strings: readonly number[];
  minFret: number;
  maxFret: number;
  /** A find inside this is the pace the rung asks for; past it the answer is shown. */
  budgetMs: number;
};

export const RUNGS: readonly Rung[] = [
  { label: 'The six open strings', notes: ALL_PCS, strings: ALL_STRINGS, minFret: 0, maxFret: 0, budgetMs: 10_000 },
  { label: 'Naturals on the low E', notes: NATURAL_PCS, strings: [5], minFret: 0, maxFret: 5, budgetMs: 9000 },
  { label: 'Naturals, low two strings', notes: NATURAL_PCS, strings: [5, 4], minFret: 0, maxFret: 3, budgetMs: 9000 },
  { label: 'Naturals, first position', notes: NATURAL_PCS, strings: ALL_STRINGS, minFret: 0, maxFret: 3, budgetMs: 8000 },
  { label: 'Naturals to the fifth', notes: NATURAL_PCS, strings: ALL_STRINGS, minFret: 0, maxFret: 5, budgetMs: 7000 },
  { label: 'Sharps and flats to the fifth', notes: ALL_PCS, strings: ALL_STRINGS, minFret: 0, maxFret: 5, budgetMs: 7000 },
  { label: 'Naturals above the fifth', notes: NATURAL_PCS, strings: ALL_STRINGS, minFret: 5, maxFret: 12, budgetMs: 6000 },
  { label: 'The whole neck', notes: ALL_PCS, strings: ALL_STRINGS, minFret: 0, maxFret: 12, budgetMs: 6000 },
];

export type Prompt = { string: number; fret: number; midi: number; name: string };

/** Every place a rung may ask about. */
export function positions(rung: Rung): Prompt[] {
  return rung.strings.flatMap((string) => {
    const out: Prompt[] = [];
    for (let fret = rung.minFret; fret <= rung.maxFret; fret++) {
      const midi = openMidi(string) + fret;
      if (rung.notes.includes(midi % 12)) out.push({ string, fret, midi, name: noteName(midi) });
    }
    return out;
  });
}

/** The next place to find, never the one just asked. `rand` is injectable so tests can pin it. */
export function nextPrompt(rung: Rung, prev: Prompt | null, rand: () => number = Math.random): Prompt {
  const all = positions(rung);
  const pool = all.length > 1 && prev ? all.filter((p) => p.midi !== prev.midi || p.string !== prev.string) : all;
  return pool[Math.floor(rand() * pool.length) % pool.length] as Prompt;
}

/** The frets drawn for a rung: what it asks about, at least six wide so a fret stays fingertip-sized. */
export function neckWindow(rung: Rung): { from: number; to: number } {
  const from = rung.minFret;
  return { from, to: Math.max(rung.maxFret, from + 5) };
}

/** Three clean runs clear a rung. */
export const CLEAR_PIPS = 3;
/** Finds a minute a run must reach to be clean: one every ten seconds, below every rung's budget. */
const CLEAN_PER_MIN = 6;

/** Where the player stands: the rung they're on (index into RUNGS) and its pips. */
export type Ladder = { at: number; pips: number };
const LADDER_START: Ladder = { at: 0, pips: 0 };

export type Climb = { ladder: Ladder; step: 'pip' | 'cleared' | 'lost' | 'none' };

/**
 * A finished run's effect on the ladder. A clean run earns a pip and the third clears the rung; a poor
 * one takes a pip back (never below none). A run with nothing played, or the top rung already cleared,
 * leaves it be.
 */
export function climb(l: Ladder, run: { found: number; seconds: number; medianMs: number | null }): Climb {
  if (run.found === 0 || run.seconds <= 0) return { ladder: l, step: 'none' };
  const rung = (RUNGS[l.at] ?? RUNGS[RUNGS.length - 1]) as Rung;
  const clean = (run.found * 60) / run.seconds >= CLEAN_PER_MIN && run.medianMs !== null && run.medianMs <= rung.budgetMs;
  if (!clean) return l.pips > 0 ? { ladder: { ...l, pips: l.pips - 1 }, step: 'lost' } : { ladder: l, step: 'none' };
  if (l.pips + 1 < CLEAR_PIPS) return { ladder: { ...l, pips: l.pips + 1 }, step: 'pip' };
  if (l.at >= RUNGS.length - 1) return { ladder: { ...l, pips: CLEAR_PIPS }, step: 'pip' };
  return { ladder: { at: l.at + 1, pips: 0 }, step: 'cleared' };
}

export function median(ms: readonly number[]): number | null {
  if (!ms.length) return null;
  const s = [...ms].sort((a, b) => a - b);
  const mid = s.length >> 1;
  const hi = s[mid] as number;
  return s.length % 2 ? hi : Math.round(((s[mid - 1] as number) + hi) / 2);
}

/** A stored ladder read back, or the start when it is missing or not one. */
export function asLadder(v: unknown): Ladder {
  const { at, pips } = (v ?? {}) as { at?: unknown; pips?: unknown };
  if (typeof at === 'number' && typeof pips === 'number' && Number.isInteger(at) && Number.isInteger(pips) && at >= 0 && at < RUNGS.length && pips >= 0 && pips <= CLEAR_PIPS) return { at, pips };
  return LADDER_START;
}
