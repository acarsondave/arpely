import { useCallback, useEffect, useRef, useState } from 'react';
import type { Beside } from './useBeside';
import { useFollow, type Follow } from './useFollow';
import { advance, nextSection, prevSection, seekTo, type Timeline } from './timeline';

/**
 * The chart's transport: a position in song seconds. On its own it moves on by animation frames at
 * `pace`; frames, not an interval, so a backgrounded tab stops, and the step is capped so coming back
 * doesn't jump several bars. With `follow` the recording owns the time and every frame reads it. With
 * `beside` the chart keeps its own time but only moves while the recording does.
 */
export function useChartClock(t: Timeline, pace: number, loop: boolean, follow: Follow | null, followPlaying: boolean, beside: Beside | null) {
  const [pos, setPos] = useState(0);
  const [running, setRunning] = useState(false);
  // Every jump writes the ref first, so a frame landing before its render can't put the old position back.
  const at = useRef(0);
  // How far an untimed recording is ahead of the chart. Only a seek or a loop here changes it.
  const ahead = useRef(0);
  const opts = useRef({ pace, loop });
  useEffect(() => {
    opts.current = { pace, loop };
  }, [pace, loop]);

  const jump = useCallback((to: number) => {
    at.current = to;
    setPos(to);
  }, []);
  const now = useCallback(() => at.current, []);
  const gap = useCallback(() => ahead.current, []);
  const setGap = useCallback((to: number) => void (ahead.current = to), []);

  const paired = !!beside;
  const held = beside?.moving === false;
  useEffect(() => {
    if (follow || !running || held) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      const next = advance(t, at.current, dt, opts.current.pace, opts.current.loop);
      if (paired && !next.ended) ahead.current += at.current + dt * opts.current.pace - next.pos;
      jump(next.pos);
      // Beside a video still playing out, frames go on at the end, so a seek back moves again.
      if (next.ended && !paired) setRunning(false);
      else frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [running, held, paired, follow, t, jump]);

  useFollow(t, at, opts, follow, jump);

  const go = (to: number) => {
    if (paired) ahead.current += at.current - to;
    jump(to);
    follow?.seek(to);
  };
  const playing = follow ? followPlaying : running;
  return {
    pos,
    playing,
    run: setRunning,
    now,
    jump,
    gap,
    setGap,
    toggle: () => {
      // Play at the end starts the song again, as a player does.
      if (!playing && at.current >= t.total) go(0);
      if (!follow) setRunning(!running);
      else if (playing) follow.pause();
      else follow.play(at.current);
    },
    seek: (to: number) => go(seekTo(t, to)),
    prev: () => go(prevSection(t, at.current)),
    next: () => go(nextSection(t, at.current)),
  };
}

export type ChartClock = ReturnType<typeof useChartClock>;
