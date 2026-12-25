import { STARTER_CHORDS } from '../plan/curriculum';
import type { SessionPlan } from '../plan/session';
import { activeRoutine, drillChordsOf, scoreHistory, type LibraryState } from '../store/library';
import { hasChord } from '../ui/Chord';

export type Pair = readonly [string, string];

/** The chords the room offers: the player's own, those with a drawing, since the pair is shown as shapes. */
export function roomChords(lib: LibraryState): string[] {
  const pool = [...new Set(drillChordsOf(lib, activeRoutine(lib) ?? { chords: [] }))].filter(hasChord);
  return pool.length >= 2 ? pool : [...STARTER_CHORDS];
}

/**
 * The pair the room opens on: the routines' slowest one-minute change by its last count, which is the one most worth
 * a minute. `perMin` is that count; with nothing counted yet it's the first two chords and there is no number to show.
 */
export function openingPair(lib: LibraryState): { pair: Pair; perMin?: number } {
  let slowest: { pair: Pair; perMin: number } | null = null;
  for (const t of lib.routines.flatMap((r) => r.tasks)) {
    const [a, b] = t.chords ?? [];
    if (t.drill !== 'changes' || !a || !b || a === b || !hasChord(a) || !hasChord(b)) continue;
    const { last } = scoreHistory(lib, t.id, '/min');
    if (last !== undefined && (!slowest || last < slowest.perMin)) slowest = { pair: [a, b], perMin: last };
  }
  if (slowest) return slowest;
  const [a = 'E', b = 'A'] = roomChords(lib);
  return { pair: [a, b] };
}

/** Every pair from the pool in a fixed order, so New pair visits all of them before one comes back. */
export function nextPair(pool: readonly string[], [a, b]: Pair): Pair {
  const pairs = pool.flatMap((x, i) => pool.slice(i + 1).map((y): Pair => [x, y]));
  const at = pairs.findIndex(([x, y]) => (x === a && y === b) || (x === b && y === a));
  return pairs[(at + 1) % pairs.length] ?? [a, b];
}

/** A minute on one pair, as Any drill would start it: free, so it ticks nothing in the routine. */
export const pairPlan = ([a, b]: Pair, now: number): SessionPlan => ({
  mode: 'task',
  routineId: '',
  routineName: 'Any drill',
  tasks: [{ id: 'free-changes', title: `${a} to ${b}`, drill: 'changes', seconds: 60, note: '', chords: [a, b] }],
  free: true,
  createdAt: now,
});
