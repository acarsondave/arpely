import { useCallback, useEffect, useRef } from 'react';
import { sectionAt, sectionSpan, type Timeline } from './timeline';
import type { Video, VideoStatus } from './player';
import type { ChartClock } from './useChartClock';

/** A recording with no section timings, playing beside a chart that keeps its own time. `moving` is false until it plays, and while it is paused or buffers. */
export type Beside = { moving: boolean };

const isMoving = ({ phase, playing, buffering }: VideoStatus) => phase === 'ready' && playing && !buffering;
export const besideOf = (status: VideoStatus): Beside => ({ moving: isMoving(status) });

/** Closer than this, in seconds, the video is where it should be and isn't sought. */
const NEAR = 0.05;

/**
 * Play and pause for a chart beside an untimed recording. Pressing Play before the player is ready is
 * remembered and starts both once it is. Pausing or playing in YouTube's own controls carries over.
 *
 * YouTube can report a start or a stop seconds late, so each time it starts moving the chart takes its
 * place from the video, `clock.gap` behind. The other way round, theater, a rotation, a mode switch or
 * coming back online builds a new player while the chart may have moved on alone, so that one is sent to
 * the chart. It is sent as it starts: seeking a video that hasn't played makes YouTube play it.
 */
export function useBeside(t: Timeline, clock: ChartClock, video: Video, on: boolean, loop: boolean) {
  const { playing: running, run, now, jump, gap, setGap } = clock;
  const rejoin = useRef(false);

  const restart = useCallback(() => {
    setGap(0);
    jump(0);
  }, [setGap, jump]);

  /** Sends a rebuilt player to the chart; true if it had to move. */
  const lineUp = useCallback(() => {
    const to = Math.max(0, now() + gap());
    const move = rejoin.current && Math.abs(video.time() - to) > NEAR;
    rejoin.current = false;
    // The video can't start before 0, so a chart further back than that gets a smaller gap.
    setGap(to - now());
    if (move) video.seek(to);
    return move;
  }, [video, now, gap, setGap]);

  /** Puts the chart where the video is, inside the section being looped. */
  const take = useCallback(() => {
    const at = video.time() - gap();
    const { from, to } = loop ? sectionSpan(t, sectionAt(t, now())) : { from: 0, to: Infinity };
    const inside = at >= from && at < to;
    if (!inside) setGap(video.time() - from);
    jump(inside ? Math.min(at, t.total) : from);
  }, [t, video, loop, now, jump, gap, setGap]);

  useEffect(() => {
    if (!on) return;
    let was = video.status;
    const stop = video.subscribe(() => {
      const is = video.status;
      const before = was;
      was = is;
      if (is.phase !== 'ready') {
        if (isMoving(before)) take();
        return;
      }
      if (before.phase !== 'ready') {
        rejoin.current = true;
        if (running) {
          lineUp();
          video.play();
        }
      }
      if (is.refused && !before.refused) run(false);
      if (is.playing && before.ended) restart();
      else if (is.playing && !lineUp() && isMoving(is) && !isMoving(before)) take();
      if (is.playing !== before.playing) run(is.playing);
    });
    return () => void stop();
  }, [on, video, running, run, restart, lineUp, take]);

  // Frames stop in a hidden tab while the video may play on. The first one back still adds its own step, so this waits for it.
  useEffect(() => {
    if (!on) return;
    let frame = 0;
    const back = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => !document.hidden && !rejoin.current && isMoving(video.status) && take());
    };
    document.addEventListener('visibilitychange', back);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', back);
    };
  }, [on, video, take]);

  if (!on) return clock;
  /** Measures the gap before a seek here changes it: the two can have drifted, or the video played on past the chart's end. */
  const measured = <A extends unknown[]>(seek: (...to: A) => void) => (...to: A) => {
    if (video.status.phase === 'ready' && !rejoin.current) setGap(video.time() - now());
    seek(...to);
  };
  const toggle = () => {
    const ready = video.status.phase === 'ready';
    // Either one at its end starts both again, or the chart would sit against the wrong part of the song.
    if (!running && (now() >= t.total || (ready && video.status.ended))) {
      restart();
      if (ready) video.seek(0);
    }
    if (ready && running) video.pause();
    else if (ready) {
      lineUp();
      video.play();
    }
    run(!running);
  };
  return { ...clock, toggle, seek: measured(clock.seek), prev: measured(clock.prev), next: measured(clock.next) };
}
