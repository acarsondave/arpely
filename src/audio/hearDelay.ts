/* Measures the way from a booked click to the mic, with one side of the headphones held to it: no strum is involved, so the player's own timing can't get into the figure. */
import type { audioInput } from './browser';
import { ClickEar } from './groove';
import type { Graph } from './strumGrid';

/** Short, but past the longest delay looked for, so a click never answers for the one before. */
const BEAT_SEC = 0.45;
/** The ear decides from this many clicks, so those from before the headphones were in place soon drop out. */
const KEEP = 16;
/** 20 seconds: time to take one side off, find the mic and hold still for the seven it takes. */
const GIVE_UP = 44;
const LOOKAHEAD_SEC = 0.12;
const TICK_MS = 25;

/** Clicks until the mic has heard them or it gives up: `click` with each one booked, then `done` once, with seconds or null. Returns the stop. */
export function hearDelay(graph: Graph, mic: Pick<typeof audioInput, 'onBlock'>, on: { click: (n: number) => void; done: (delay: number | null) => void }): () => void {
  const ear = new ClickEar(graph.sampleRate, BEAT_SEC, { keep: KEEP });
  let next = graph.now() + LOOKAHEAD_SEC;
  let clicks = 0;
  const book = () => {
    const now = graph.now();
    for (; next < now + LOOKAHEAD_SEC && clicks < GIVE_UP; next += BEAT_SEC) {
      if (next < now) continue;
      graph.click(next, false);
      ear.expect(next);
      on.click(++clicks);
    }
  };
  const scheduler = setInterval(book, TICK_MS);
  const deaf = mic.onBlock((block, _rate, at) => {
    ear.push(block, at);
    if (ear.latency === null && ear.clicks < GIVE_UP) return;
    stop();
    on.done(ear.latency);
  });
  const stop = () => {
    clearInterval(scheduler);
    deaf();
  };
  book();
  return stop;
}
