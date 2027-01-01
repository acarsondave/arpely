import { useEffect, useRef, useState } from 'react';
import { audioInput } from './browser';
import { firstClick, wasSpoken } from './countedIn';
import { drumBeat } from './drums';
import { roundTrip, wayToEar } from './headphonePair';

/** How far ahead clicks are booked on the context clock: covers a timer that fires late. */
const LOOKAHEAD_SEC = 0.12;
const TICK_MS = 25;
/** The playhead moves in quarter slots: finer only re-renders the staff for nothing the eye can see. */
const GRAIN = 4;
/** Ticks the context clock may stand still before it counts as stopped: 1.5 s. A busy page delays ticks, so it isn't mistaken for one. */
const STALL_TICKS = 60;

export type RiffTempo = {
  /** One tab slot in seconds. */
  slotSec: number;
  /** [from, to) in slots: the stretch the playhead loops over. */
  span: readonly [number, number];
  /** Slots per click (a beat) and per bar; the click on a bar line is accented. */
  clickEvery: number;
  bar: number;
  /** Count-in clicks before the first slot; 0 starts at once (a tempo step mid-drill). */
  countIn: number;
  click: boolean;
  /** The click is a drum beat; the count-in stays a click. */
  drums?: boolean;
  /** A new slotSec retunes the running click from its next beat instead of restarting it with a count-in. */
  keepPhase?: boolean;
};

/**
 * The riff drill's clock, on the mic's own audio clock so the playhead and the notes heard share one
 * timeline. Books the count-in and the click, and reports the playhead as heard (output latency
 * taken off) once per quarter slot: `pos` in slots inside the span (negative while counting in) and
 * `lap`, the passes over the span since it started. A new `run` restarts it with a fresh count even when nothing else
 * changed (Again); until it has, the reading is still the last run's, and `run` says so. `start` goes up each time the
 * playhead goes back to the span's start, whatever sent it there. `exact(t)` is the playhead at context time `t` (default
 * now), unrounded, in slots since the span's first and on over the laps, for a note the mic heard at `t`: on headphones
 * that was measured, the way back through the mic counts too. `stalled`: the audio clock has stopped, as an
 * overloaded or unplugged output makes it, and the playhead with it. Null while off or the mic isn't live.
 */
export function useRiffClock(on: boolean, tempo: RiffTempo, run: number): { pos: number; lap: number; run: number; start: number; stalled: boolean; exact: (t?: number) => number } | null {
  const [at, setAt] = useState<{ pos: number; lap: number; run: number; start: number } | null>(null);
  const [stalled, setStalled] = useState(false);
  const starts = useRef(0);
  // The quarter-slot `pos` is for drawing; a note's timing needs the playhead to the sample.
  const exact = useRef<(t?: number) => number>(() => NaN);
  const [readExact] = useState(() => (t?: number) => exact.current(t));
  const { slotSec, clickEvery, bar, countIn, click, drums, keepPhase } = tempo;
  const [from, to] = tempo.span;
  const live = audioInput.clock !== null;
  const last = useRef('');
  // Read by the running clock on each tick: with `keepPhase` a new tempo or count-in doesn't restart it.
  const pace = useRef({ slotSec, countIn });
  useEffect(() => {
    pace.current = { slotSec, countIn };
  }, [slotSec, countIn]);
  const restartOn = keepPhase ? 'kept' : `${slotSec}:${countIn}`;

  useEffect(() => {
    const graph = audioInput.clock;
    if (!on || !graph) return;
    const len = to - from;
    const start = ++starts.current;
    // The coach's count is the count-in: the span starts on the beat it led to. One only seen leads to these clicks.
    const counted = firstClick(graph, clickEvery * pace.current.slotSec);
    const countIn = counted !== null && wasSpoken() ? 0 : pace.current.countIn;
    // Clicks are numbered from the first count-in click; the span's first slot is click `countIn`. Each
    // click's time runs from an anchor (click `k` at time `t`, `slot` seconds a slot), moved to the next
    // unbooked click on a tempo change, so the pulse carries on unbroken. The anchor before it still times
    // notes heard just before the change.
    type Anchor = { k: number; t: number; slot: number };
    let anchor: Anchor = { k: countIn, t: (counted ?? graph.now() + LOOKAHEAD_SEC) + countIn * clickEvery * pace.current.slotSec, slot: pace.current.slotSec };
    let before: Anchor | null = null;
    const clickAt = (k: number) => anchor.t + (k - anchor.k) * clickEvery * anchor.slot;
    // Slots since the span's first slot at context time `t`, negative while counting in.
    const slotsAt = (t: number) => {
      const a = before && t < anchor.t ? before : anchor;
      return (a.k - countIn) * clickEvery + (t - a.t) / a.slot;
    };
    exact.current = (t = graph.now()) => slotsAt(t - (roundTrip(graph) ?? 0));
    let booked = 0;
    /** Booked and not sounded yet, so leaving takes them back: the first click is booked well ahead, and a beat's last hat with its first stroke. */
    let due: { at: number; stop: () => void }[] = [];
    let stood = { at: NaN, ticks: 0 };
    const book = () => {
      const now = graph.now();
      stood = now === stood.at ? { at: now, ticks: stood.ticks + 1 } : { at: now, ticks: 0 };
      setStalled(stood.ticks >= STALL_TICKS);
      if (pace.current.slotSec !== anchor.slot) {
        // A second change before the next click keeps the earlier tempo as the one notes before it ran at.
        if (anchor.k !== booked) before = anchor;
        anchor = { k: booked, t: clickAt(booked), slot: pace.current.slotSec };
      }
      // The first click is booked at once: Start makes the page stall, and a count-in missing its first click brings the player in a beat late.
      while (booked === 0 || clickAt(booked) < now + LOOKAHEAD_SEC) {
        const t = clickAt(booked);
        const counting = booked < countIn;
        // A stalled timer would book the missed clicks in the past as one burst: they're skipped.
        if (t >= now && (counting || click)) {
          const slot = (booked - countIn) * clickEvery;
          const inBar = (from + slot) % bar;
          due = due.filter((s) => s.at > now);
          if (counting || !drums) due.push({ at: t, stop: graph.click(t, counting ? booked === 0 : inBar === 0) });
          else for (const { drum, part } of drumBeat(Math.floor(inBar / clickEvery), Math.round(bar / clickEvery), clickEvery)) {
            const at = t + part * clickEvery * anchor.slot;
            due.push({ at, stop: graph.drum(at, drum) });
          }
        }
        booked++;
      }
      const heard = slotsAt(now - (wayToEar(graph) ?? 0));
      const lap = heard < 0 ? 0 : Math.floor(heard / len);
      const pos = heard < 0 ? heard : from + (heard - lap * len);
      const q = { pos: Math.floor(pos * GRAIN) / GRAIN, lap, run, start };
      const key = `${q.pos}:${q.lap}`;
      if (key !== last.current) {
        last.current = key;
        setAt(q);
      }
    };
    const timer = setInterval(book, TICK_MS);
    book();
    return () => {
      clearInterval(timer);
      const now = graph.now();
      for (const s of due) if (s.at > now) s.stop();
      last.current = '';
      setAt(null);
      setStalled(false);
    };
  }, [on, live, run, restartOn, from, to, clickEvery, bar, click, drums]);

  return on && live && at ? { ...at, stalled, exact: readExact } : null;
}
