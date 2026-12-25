import { useEffect, useMemo, useRef, useState } from 'react';
import { playScore, warmScore, type Playing } from '../audio/player';
import { soundProblem } from '../audio/speaker';
import type { Song } from '../plan/songs';
import { useMyRiffs } from '../riffs/mine';
import { tabFor } from '../riffs/songTab';
import { backing } from './backing';
import { sectionAt, sectionSpan, type Timeline } from './timeline';
import type { Follow } from './useFollow';

type State = { phase: 'idle' | 'starting' | 'playing'; problem?: string };

/**
 * The song played on the guitar, for the chart to follow while `on`: the chart moves only while the sound does, so it
 * never looks as if it is playing when nothing can be heard. `problem` says why the last press made no sound.
 */
export function useSongGuitar(song: Song, t: Timeline, on: boolean, pace: number, loop: boolean) {
  const saved = tabFor(useMyRiffs().riffs, song.id);
  const score = useMemo(() => backing(song, t, saved), [song, t, saved]);
  const [state, setState] = useState<State>({ phase: 'idle' });
  const live = useRef<Playing | null>(null);
  /** The press still waiting for its sound, and where the chart has been moved to meanwhile. */
  const pending = useRef<{ at: number } | null>(null);
  /** Where the sound ended by itself, until the chart has read it. */
  const ended = useRef<number | null>(null);
  const opts = useRef({ score, pace, loop });
  useEffect(() => {
    opts.current = { score, pace, loop };
  }, [score, pace, loop]);

  const guitar = useMemo(() => {
    const span = (at: number) => (opts.current.loop ? sectionSpan(t, sectionAt(t, at)) : null);
    const stop = () => {
      pending.current = null;
      live.current?.stop();
      live.current = null;
      setState({ phase: 'idle' });
    };
    const play = (from: number) => {
      // Pressed again while it loads: the player changed their mind.
      if (pending.current) return stop();
      const press = { at: from };
      pending.current = press;
      setState({ phase: 'starting' });
      const onEnd = (problem?: Error) => {
        ended.current = live.current?.pos() ?? null;
        live.current = null;
        setState({ phase: 'idle', problem: problem && soundProblem(problem) });
      };
      playScore(opts.current.score, { speed: opts.current.pace, from, loop: span(from), onEnd }).then(
        (p) => {
          if (pending.current !== press) return p?.stop();
          pending.current = null;
          if (!p) return setState({ phase: 'idle' });
          live.current = p;
          p.setSpeed(opts.current.pace);
          p.setLoop(span(press.at));
          if (press.at !== from) p.seek(press.at);
          setState({ phase: 'playing' });
        },
        (err: unknown) => {
          if (pending.current !== press) return;
          pending.current = null;
          setState({ phase: 'idle', problem: soundProblem(err) });
        },
      );
    };
    const follow: Follow = {
      pos: (at) => {
        const to = live.current?.pos() ?? ended.current ?? at;
        ended.current = null;
        return to;
      },
      play,
      pause: stop,
      seek: (to) => {
        ended.current = null;
        if (pending.current) pending.current.at = to;
        live.current?.setLoop(span(to));
        live.current?.seek(to);
      },
    };
    return { follow, stop, reloop: () => live.current?.setLoop(span(live.current.pos())) };
  }, [t]);

  useEffect(() => live.current?.setSpeed(pace), [pace]);
  useEffect(() => guitar.reloop(), [guitar, loop]);
  // Leaving the song, or a recording taking over, stops the guitar.
  useEffect(() => (on ? guitar.stop : undefined), [on, guitar]);
  useEffect(() => {
    if (on) warmScore(score);
  }, [on, score]);

  return { follow: guitar.follow, playing: state.phase === 'playing', starting: state.phase === 'starting', problem: state.problem };
}
