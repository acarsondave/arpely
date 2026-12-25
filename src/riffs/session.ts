import type { Mark } from './follow';

/*
 * What a drill session adds up to for the result screen: per note, how often it was played clean
 * over the passes that reached it, and where the right notes landed against the click.
 */

export type Tally = {
  /** Per note index: passes that reached it, and passes it was clean on. */
  seen: Record<number, number>;
  clean: Record<number, number>;
  passes: number;
  /** Whether another note was heard in place of a right one. */
  slipped: boolean;
  /** Right notes against the click, in ms (negative = early). */
  offsets: number[];
};

export const emptyTally = (): Tally => ({ seen: {}, clean: {}, passes: 0, slipped: false, offsets: [] });

/** A finished pass's marks (Follow.prev) into the tally. */
export function addPass(t: Tally, marks: Record<number, Mark>): Tally {
  const seen = { ...t.seen };
  const clean = { ...t.clean };
  for (const [k, m] of Object.entries(marks)) {
    const i = Number(k);
    seen[i] = (seen[i] ?? 0) + 1;
    if (m === 'heard') clean[i] = (clean[i] ?? 0) + 1;
  }
  return { ...t, seen, clean, passes: t.passes + 1, slipped: t.slipped || Object.values(marks).includes('wrong') };
}

export const addOffset = (t: Tally, ms: number): Tally => ({ ...t, offsets: [...t.offsets, ms] });

export type Summary = {
  /** Per note index 0-1, for notes the session reached; undefined for the rest. */
  heat: (number | undefined)[];
  /** Notes clean over every note played, as a whole percent. */
  cleanPct: number;
  /**
   * Timing spread in ms: the mean distance of each note from the player's own median. The median
   * absorbs the mic's fixed input lag, which would otherwise read as every note being late.
   */
  spread: number | null;
  /** Each note's offset from that median, for the dots. */
  around: number[];
};

const median = (xs: readonly number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  const hi = s[m] ?? 0;
  return s.length % 2 ? hi : ((s[m - 1] ?? hi) + hi) / 2;
};

export function summarise(t: Tally, noteCount: number): Summary {
  const heat = Array.from({ length: noteCount }, (_, i) => {
    const seen = t.seen[i];
    return seen ? (t.clean[i] ?? 0) / seen : undefined;
  });
  const seen = Object.values(t.seen).reduce((a, b) => a + b, 0);
  const clean = Object.values(t.clean).reduce((a, b) => a + b, 0);
  const cleanPct = seen ? Math.round((clean / seen) * 100) : 0;
  if (t.offsets.length < 2) return { heat, cleanPct, spread: null, around: [] };
  const mid = median(t.offsets);
  const around = t.offsets.map((o) => o - mid);
  const spread = Math.round(around.reduce((a, o) => a + Math.abs(o), 0) / around.length);
  return { heat, cleanPct, spread, around };
}

/** The bar holding most of the weak notes (under 75% clean), 0-based; null when none are weak. */
export function weakestBar(heat: readonly (number | undefined)[], ts: readonly number[], bar: number): number | null {
  const by = new Map<number, number>();
  heat.forEach((h, i) => {
    if (h === undefined || h >= WEAK) return;
    const b = Math.floor((ts[i] ?? 0) / bar);
    by.set(b, (by.get(b) ?? 0) + 1);
  });
  let best: number | null = null;
  for (const [b, n] of by) if (best === null || n > (by.get(best) ?? 0)) best = b;
  return best;
}

/** Below this share clean, a note is weak: ringed on the tab and named. tab.tsx draws the same line. */
export const WEAK = 0.75;
