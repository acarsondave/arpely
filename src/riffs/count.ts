import type { Note, Riff } from './model';

/* How a riff is counted: the beat its slots make, and the word said on each one. */

type Timing = Pick<Riff, 'bar' | 'beat'>;
type Played = Timing & { notes: readonly Note[] };
const BEATS: Record<number, number> = { 2: 1, 3: 1, 4: 1, 12: 3, 16: 4, 24: 6 };
/** Slots in a beat. Riffs saved before the beat was kept have the one their bar most likely means. */
export const beatIn = (r: Timing) => (r.beat && r.bar % r.beat === 0 ? r.beat : (BEATS[r.bar] ?? (r.bar % 2 ? 1 : 2)));
/** Beats a minute, as a player knows a tempo; `bpm` is stored in slots. */
export const beatsPerMinute = (r: Timing & Pick<Riff, 'bpm'>) => Math.round(r.bpm / beatIn(r));

/** How each part of a beat is said, by how far through the beat it is, in twelfths. */
const SAID: Record<number, string> = { 3: 'e', 4: 'trip', 6: '+', 8: 'let', 9: 'a' };
export type Count = { text: string; /** Said whether or not a note is on it: the beats and their halves. */ steady: boolean };
/**
 * What is counted on each slot of a riff, as printed under tab: 1 + 2 +, 1 e + a, 1 trip let. Three notes spread over
 * two beats are counted "3 trip let" across both, so the second beat's number is left out.
 */
export function countRow(r: Played & Pick<Riff, 'slots'>): Count[] {
  const beat = beatIn(r);
  const played = new Set(r.notes.map((n) => n.t));
  const wide = (t: number) => {
    const pair = t - ((t % r.bar) % (beat * 2));
    const third = (beat * 2) / 3;
    const spread = Number.isInteger(third) && beat % 2 === 0 && played.has(pair + third) && played.has(pair + 2 * third) && !played.has(pair + beat);
    return spread ? (t - pair) / third : null;
  };
  return Array.from({ length: r.slots }, (_, t) => {
    const at = t % r.bar;
    const third = wide(t);
    if (third !== null && third !== 0) return { text: third === 1 ? 'trip' : third === 2 ? 'let' : '', steady: false };
    const part = ((at % beat) * 12) / beat;
    if (part === 0) return { text: String(Math.floor(at / beat) + 1), steady: true };
    return { text: SAID[part] ?? '', steady: part === 6 };
  });
}

/** The fewest slots between two notes, at most half a beat: hearing and layout scale by it, so a finely cut bar isn't judged tighter or drawn wider than its notes need. */
export function grainOf(r: Played) {
  const at = [...new Set(r.notes.map((n) => n.t))].sort((a, b) => a - b);
  const gaps = at.slice(1).map((t, i) => t - (at[i] ?? 0));
  return Math.max(1, Math.floor(Math.min(beatIn(r) / 2, ...gaps)));
}
