import { useSyncExternalStore } from 'react';

/**
 * How far off the string is, apart from the rest of the tuner's state: it changes with every reading, ~90 a second,
 * and only the needle and the number draw it.
 */
export class Dial {
  /** Cents, unrounded. */
  at = 0;
  private readonly listeners = new Set<() => void>();

  set(at: number) {
    if (at === this.at) return;
    this.at = at;
    this.listeners.forEach((l) => l());
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  readonly cents = () => Math.round(this.at);
}

/** Whole cents: redraws the caller only when they change. */
export const useCents = (dial: Dial) => useSyncExternalStore(dial.subscribe, dial.cents);

/** Closer than this, cents, and the needle is there: under a tenth of a pixel on the largest gauge. */
const THERE = 0.05;

/**
 * Where a needle at `at` is `ms` later on its way to `to`: 98% of any distance is covered in `settle` ms. The step depends
 * on the time passed, not on the frames drawn, so a dropped frame costs no ground and a new target needs no restart.
 */
export function glide(at: number, to: number, ms: number, settle: number): number {
  const next = to + (at - to) * Math.exp((-4 * Math.max(0, ms)) / settle);
  return Math.abs(to - next) < THERE ? to : next;
}
