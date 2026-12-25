import { chordsOf } from '../plan/barChords';
import { wide } from '../songs/BarChords';
import type { ChartBar } from '../songs/timeline';

/*
 * How the tab's chord names share a line: each is set to fit before the next change, so two chords a beat apart never
 * run together. A name shrinks to MIN, then the bar number gives way, then the tab spreads (slotPx). Where spreading would
 * hide the next bar, or drop bars from a line, the quality shrinks first, as far as SMALL. A line already down to one bar
 * has nothing left to give: there the whole name goes under MIN, since a cut or covered name is worse than a small one.
 */

/** One chord of the song and the slots it lasts for, `to` left out; part slots, where a tab counts fewer slots than beats. `lead` is a bar's first chord, which carries its number. */
export type Change = { bar: ChartBar; chord: string; from: number; to: number; lead: boolean };

export const changesOf = (bars: readonly ChartBar[], slots: number, beats: number): Change[] =>
  bars.flatMap((bar) =>
    chordsOf(bar).map(({ chord, at }, i, all) => {
      const slot = (beat: number) => bar.index * slots + (beat * slots) / beats;
      return { bar, chord, from: slot(at), to: slot(all[i + 1]?.at ?? beats), lead: i === 0 };
    }),
  );

/** The change a slot falls in; before the song starts, its first. */
export const sounding = (changes: readonly Change[], slot: number) => Math.max(0, changes.findLastIndex((c) => c.from <= slot));

const MIN = 14; // px: the type floor
const PAD = 8; // before a name
const SMALL = 0.72; // the least a name's quality is set at, beside its root
const SPARE = 1.05; // `wide` is an estimate, and system fonts differ a little

/** A name's width in em, its quality at `scale`. */
const em = (chord: string, scale: number) => {
  const root = wide(chord.slice(0, 1));
  return (root + ((wide(chord) - root) * scale) / SMALL) * SPARE;
};
/** The room a bar number takes, with the gap after it. */
const numW = (n: number) => String(n).length * 8 + 6;

/** The slot, in px, that leaves every chord of the song room for its name: `full` size, and at `least`. */
export const needOf = (changes: readonly Change[]) => {
  const need = (scale: number) => Math.max(0, ...changes.map((c) => (PAD + MIN * em(c.chord, scale)) / (c.to - c.from)));
  return { full: need(1), least: need(SMALL) };
};

/** A song's changes and the slot they need, worked out once a song. */
export const namesOf = (...song: Parameters<typeof changesOf>) => {
  const changes = changesOf(...song);
  return { changes, need: needOf(changes) };
};

/** A roll's slot: `base`, or wider for the names, but past `cap` only as far as they can't do without. */
export const slotPx = (base: number, cap: number, { full, least }: ReturnType<typeof needOf>) => Math.max(base, Math.ceil(least), Math.min(Math.ceil(full), Math.floor(cap)));

/** `num`: whether the bar number is shown, on a bar's first chord where it fits. `width`: all it takes, in px. */
export type Fit = { size: number; scale: number; num: boolean; width: number };

/** How a chord is set in `room` px, at most `max` px tall. */
export function fitName({ bar, chord, lead }: Change, room: number, max: number): Fit {
  const set = (num: boolean): Fit => {
    const before = PAD + (num ? numW(bar.index + 1) : 0);
    const px = room - before;
    let [size, scale] = [Math.min(max, px / em(chord, 1)), 1];
    if (size < MIN - 1e-6) {
      const root = em(chord, 0);
      scale = Math.max(SMALL, Math.min(1, (px / MIN - root) / (em(chord, 1) - root || 1)));
      size = Math.min(MIN, px / em(chord, scale));
    }
    return { size, scale, num, width: before + size * em(chord, scale) };
  };
  const beside = set(true);
  return lead && beside.size >= MIN - 1e-6 && beside.scale === 1 ? beside : set(false);
}
