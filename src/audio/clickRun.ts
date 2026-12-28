/* Runs a metronome's clicks: booked ahead on a clock, or through the speaker alone when no mic is on. */
import type { ClickTone } from './click';
import { clicksAsFiles, fileClicks, speakerClock, type ClickClock } from './clickTrack';
import { beatIn } from './countedIn';
import { freeSpeaker } from './speaker';

/** How far ahead clicks are booked on the context clock: covers a timer that fires late (as riffClock). */
const LOOKAHEAD_SEC = 0.12;
/** The least notice a first click needs to land on the beat a count-in led to. */
const SOON_SEC = 0.02;
const TICK_MS = 25;
/** A speaker whose clock stands still this long has stopped. */
const STILL_MS = 1000;
const PRESSES = ['pointerup', 'click', 'keydown'] as const;

/** Books clicks on `graph` until the returned function is called; `show` is told the beat being heard, or -1. */
export function schedule(graph: ClickClock, pace: () => { bpm: number; beats: number }, tone: ClickTone, show: (beat: number) => void): () => void {
  const late = graph.latency() ?? 0;
  const counted = beatIn(SOON_SEC + late, 60 / pace().bpm);
  let next = graph.now() + (counted === null ? LOOKAHEAD_SEC : counted - late);
  let index = 0;
  let shown = -1;
  const booked: { at: number; beat: number; stop: () => void }[] = [];
  const tick = () => {
    const now = graph.now();
    while (next < now + LOOKAHEAD_SEC) {
      const b = index % pace().beats;
      // A stalled timer (a background tab) would book the missed clicks as one burst: they're skipped.
      if (next >= now) booked.push({ at: next, beat: b, stop: graph.click(next, b === 0, tone) });
      index++;
      next += 60 / pace().bpm;
    }
    const heard = now - (graph.latency() ?? 0);
    while (booked.length > 1 && (booked[1]?.at ?? Infinity) <= heard) booked.shift();
    const first = booked[0];
    const b = first && first.at <= heard ? first.beat : -1;
    if (b !== shown) show((shown = b));
  };
  const timer = setInterval(tick, TICK_MS);
  tick();
  return () => {
    clearInterval(timer);
    const now = graph.now();
    for (const c of booked) if (c.at > now) c.stop();
  };
}

/** The latest click to want the speaker: an older one that starts late must not let go of it. */
let newest = 0;

/** The click through the speaker alone. When the browser wants a press first, or the phone took the sound (a call, a lock), `onProblem` is told and the next press starts it. */
export function playOnSpeaker(pace: () => { bpm: number; beats: number }, tone: ClickTone, show: (beat: number) => void, onProblem: (problem: boolean) => void): () => void {
  let over = false;
  const me = ++newest;
  const letGo = () => void (me === newest && freeSpeaker());
  let turn = 0;
  let stop: (() => void) | undefined;
  const presses = (on: boolean) => PRESSES.forEach((e) => (on ? addEventListener : removeEventListener)(e, begin, true));
  const heard = (b: number) => {
    onProblem(false);
    show(b);
  };
  const refused = (err: unknown) => {
    if (over) return;
    console.warn('Metronome: the click is not sounding.', err);
    stop?.();
    stop = undefined;
    show(-1);
    onProblem(true);
    presses(true);
  };
  /** Books clicks on `clock`, and watches that it moves: one the phone has stopped still takes bookings, in silence. */
  function run(clock: ClickClock) {
    presses(false);
    const end = schedule(clock, pace, tone, heard);
    let last = NaN;
    const watch = setInterval(() => {
      const t = clock.now();
      if (t === last) refused(new Error('The speaker stopped'));
      last = t;
    }, STILL_MS);
    stop = () => {
      clearInterval(watch);
      end();
    };
  }
  function begin() {
    const mine = ++turn;
    if (clicksAsFiles()) {
      presses(false);
      stop = fileClicks(pace, tone, heard, refused);
      return;
    }
    // A press while the start is pending asks again: the browser may be waiting for exactly that.
    presses(true);
    speakerClock().then(
      // Stopped meanwhile: starting claimed the speaker, so it is let go again.
      (clock) => (over ? letGo() : mine === turn && run(clock)),
      (err: unknown) => (over ? letGo() : mine === turn && refused(err)),
    );
  }
  begin();
  return () => {
    over = true;
    presses(false);
    stop?.();
    freeSpeaker();
  };
}
