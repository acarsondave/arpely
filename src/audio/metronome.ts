import { useEffect, useRef, useState } from 'react';
import { audioInput, useInputState } from './browser';
import type { ClickTone } from './click';

/** How far ahead clicks are booked on the context clock: covers a timer that fires late (as riffClock). */
const LOOKAHEAD_SEC = 0.12;
const TICK_MS = 25;

/**
 * A drill's metronome: clicks booked ahead on the mic's own audio clock, so they land to the
 * sample however busy the page is, with the bar's first beat accented. Returns the beat being heard
 * (output latency taken off, 0 to beats-1) for the beat dots, or null while off or the mic isn't live.
 * A tempo change carries on from the last booked beat, so the bar keeps its place; stopping cancels clicks
 * already booked. A new `run` restarts it on a fresh bar. Chord drills pass the `chord` tone so the hearer
 * can't count a click.
 */
export function useMetronome(on: boolean, bpm: number, beats: number, run: number, tone: ClickTone = 'strum'): number | null {
  const [beat, setBeat] = useState<number | null>(null);
  // Read by the running scheduler on each tick, so a tempo change doesn't restart the bar.
  const pace = useRef({ bpm, beats });
  useEffect(() => {
    pace.current = { bpm, beats };
  }, [bpm, beats]);
  // The clock exists only while the mic is live: this re-runs the scheduler when it comes up.
  const live = useInputState().status === 'live';

  useEffect(() => {
    if (!on || !live) return;
    const graph = audioInput.clock;
    if (!graph) return;
    let next = graph.now() + LOOKAHEAD_SEC;
    let index = 0;
    let shown = -1;
    const booked: { at: number; beat: number; stop: () => void }[] = [];
    const tick = () => {
      const now = graph.now();
      while (next < now + LOOKAHEAD_SEC) {
        const b = index % pace.current.beats;
        // A stalled timer (a background tab) would book the missed clicks as one burst: they're skipped.
        if (next >= now) booked.push({ at: next, beat: b, stop: graph.click(next, b === 0, tone) });
        index++;
        next += 60 / pace.current.bpm;
      }
      const heard = now - (graph.latency() ?? 0);
      while (booked.length > 1 && (booked[1]?.at ?? Infinity) <= heard) booked.shift();
      const first = booked[0];
      const b = first && first.at <= heard ? first.beat : -1;
      if (b !== shown) {
        shown = b;
        setBeat(b < 0 ? null : b);
      }
    };
    const timer = setInterval(tick, TICK_MS);
    tick();
    return () => {
      clearInterval(timer);
      const now = graph.now();
      for (const c of booked) if (c.at > now) c.stop();
      setBeat(null);
    };
  }, [on, live, run, tone]);

  return on && live ? beat : null;
}
