import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { audioInput, useInputState } from './browser';
import type { ClickTone } from './click';
import { playOnSpeaker, schedule } from './clickRun';
import { wayToEar } from './headphonePair';

/**
 * A drill's metronome: clicks booked ahead on the mic's own audio clock, so they land to the
 * sample however busy the page is, with the bar's first beat accented. Returns the beat being heard
 * (output latency taken off, 0 to beats-1) for the beat dots, or null while off or the mic isn't live.
 * A tempo change carries on from the last booked beat, so the bar keeps its place; stopping cancels clicks
 * already booked. A new `run` restarts it on a fresh bar. Chord drills pass the `chord` tone so the hearer
 * can't count a click. `alone` is for a drill that doesn't listen: with no mic on, it clicks through the speaker, and is
 * told whether that is stuck.
 */
export function useMetronome(on: boolean, bpm: number, beats: number, run: number, tone: ClickTone = 'strum', alone?: (stuck: boolean) => void): number | null {
  const [beat, setBeat] = useState<number | null>(null);
  // Read by the running scheduler on each tick, so a tempo change doesn't restart the bar.
  const pace = useRef({ bpm, beats });
  useEffect(() => {
    pace.current = { bpm, beats };
  }, [bpm, beats]);
  // The mic's clock exists only while it is live: this re-runs the scheduler when it comes up.
  const { status } = useInputState();
  const live = status === 'live';
  // Safari ends a mic that is just opening when the page claims the speaker.
  const solo = !!alone && !live && status !== 'starting';
  const told = useEffectEvent((stuck: boolean) => alone?.(stuck));

  useEffect(() => {
    const show = (b: number) => setBeat(b < 0 ? null : b);
    const graph = live ? audioInput.clock : null;
    if (!on || (!graph && !solo)) return;
    const stop = graph ? schedule({ now: graph.now, click: graph.click, latency: () => wayToEar(graph) }, () => pace.current, tone, show) : playOnSpeaker(() => pace.current, tone, show, (stuck) => told(stuck));
    return () => {
      stop();
      setBeat(null);
      told(false);
    };
  }, [on, live, solo, run, tone]);

  return on && (live || solo) ? beat : null;
}
