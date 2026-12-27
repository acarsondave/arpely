/* Alternate picking: one pick on every click, down then up, the pick held flat for the first half and angled for the
 * second. The mic hears when a pick lands, never its direction or angle, so both are asked for and only time is scored. */
import { inTimePercent, PICK_IN_TIME_MS } from '../audio/groove';
import type { StrumTimingView } from '../audio/strumTiming';

export const HALVES = ['Flat', 'Angled'] as const;
export type Half = (typeof HALVES)[number];

/** The first click of the angled half, in a take of `seconds`. */
export const angledFrom = (seconds: number, bpm: number) => Math.ceil(((seconds / 2) * bpm) / 60);

export const halfAt = (click: number, angled: number): Half => (click >= angled ? 'Angled' : 'Flat');

/** How much of each half is behind at `click`, 0 to 1, in a take of `clicks` clicks. */
export function doneOf(click: number, angled: number, clicks: number): Record<Half, number> {
  const share = (n: number, of: number) => Math.min(1, Math.max(0, n / Math.max(1, of)));
  return { Flat: share(click + 1, angled), Angled: share(click + 1 - angled, clicks - angled) };
}

/**
 * Percent in time of each half on its own; null where too few picks were heard to say. `last` is the last click the take's own percent counts.
 * Like that percent, a half counts every click from the take's first pick on, so a stop at the switch is missed clicks in both.
 * `offsets` is every pick of the take: whether it was more than luck is judged on all of it, as its own percent is, so the three agree.
 */
export function halvesOf({ hits, clicks, offsets }: Pick<StrumTimingView, 'hits' | 'clicks' | 'offsets'>, angled: number, last: number, beat: number): Record<Half, number | null> {
  const first = Math.min(...clicks);
  const of = (half: Half, from: number, end: number) => {
    const mine = hits.flatMap((ms, i) => {
      const k = clicks[i];
      return k !== undefined && halfAt(k, angled) === half ? [[k, ms] as const] : [];
    });
    return inTimePercent({ hits: new Map(mine), offsets }, end, beat, PICK_IN_TIME_MS, Math.max(first, from));
  };
  return { Flat: of('Flat', 0, Math.min(last, angled - 1)), Angled: of('Angled', angled, last) };
}
