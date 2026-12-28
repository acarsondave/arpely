/* Which recording plays a note. On its own, so scripts/ear-lift.mjs picks the same one. */

/**
 * A recorded note: its string (tab order, 0 = high e), key, and measured tuning against equal temperament in cents.
 * Layer 0 is a medium stroke and 1 a hard one, except on the electric, whose layers are two takes of one stroke.
 */
export type Zone = { s: number; key: number; layer: number; cents: number };

/** A note to play. Without a string it's taken on the thinnest one that reaches it, as in first position. */
export type Want = { midi: number; s?: number; hard?: boolean };

/** Open strings in tab order. */
const OPEN = [64, 59, 55, 50, 45, 40];

/**
 * The recorded note to bend into the wanted one and the playback rate that lands it in tune. A string away counts for a
 * little more than a fret, since the same pitch sounds darker on a thicker string. On a tie the note above, since
 * bending down keeps a guitar's body where bending up thins it.
 */
export function zoneFor(zones: readonly Zone[], { midi, s, hard = false }: Want): { zone: Zone; rate: number } {
  const string = s ?? OPEN.findIndex((o) => o <= Math.round(midi));
  const cost = (z: Zone) => Math.abs(z.key - midi) + 1.2 * Math.abs(z.s - string) + (z.key < midi ? 0.1 : 0) + (z.layer === Number(hard) ? 0 : 0.01);
  const zone = zones.reduce((best, z) => (cost(z) < cost(best) ? z : best));
  return { zone, rate: 2 ** ((midi - zone.key - zone.cents / 100) / 12) };
}
