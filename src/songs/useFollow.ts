import { useEffect, type RefObject } from 'react';
import { sectionAt, sectionSpan, type Timeline } from './timeline';

/**
 * A recording, or the app's own guitar, that the chart follows: it keeps the time and the chart reads it. Positions are
 * song seconds. `at` is where the chart is, for a follower with no place of its own while it is silent.
 */
export type Follow = { pos(at: number): number; play(at: number): void; pause(): void; seek(pos: number): void };

/** Reads the followed recording's position into the chart every frame, and keeps a looped section looping. */
export function useFollow(t: Timeline, at: RefObject<number>, opts: RefObject<{ loop: boolean }>, follow: Follow | null, jump: (to: number) => void) {
  // Following, frames run while paused too, so a seek made in YouTube's own controls still moves the
  // chart. Equal positions don't re-render.
  useEffect(() => {
    if (!follow) return;
    let frame = requestAnimationFrame(function tick() {
      const next = follow.pos(at.current);
      const { from, to } = sectionSpan(t, sectionAt(t, at.current));
      // A loop wraps only when playback runs over the section end, not when a seek lands past it.
      if (opts.current.loop && at.current < to && next >= to && next - at.current < 1) {
        follow.seek(from);
        jump(from);
      } else jump(next);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [follow, t, at, opts, jump]);
}
