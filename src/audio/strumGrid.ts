/* The metronome under both strum drills: books the clicks, hears the way back to the mic, and says which strums belong to the take. */
import type { audioInput } from './browser';
import { firstClick } from './countedIn';
import { ClickEar, StrumEar } from './groove';

/** How far ahead the metronome books clicks on the context clock: covers a timer that fires late. */
const LOOKAHEAD_SEC = 0.12;
/** How often the scheduler wakes. */
const TICK_MS = 25;
/** No strum for this long counts as quiet time; a take that is mostly quiet isn't kept. */
const QUIET_MS = 6000;

export type ClickState = 'heard' | 'waiting' | 'deaf';

export type Graph = NonNullable<typeof audioInput.clock>;
/** One run of clicks between pauses: where click 0 would be on its clock, its first click, and the click after the last one booked. */
type Stretch = { start: number; from: number; to: number };
/** A strum as the mic heard it, in the stretch it was heard in. */
type Raw = { t: number; stretch: Stretch };
/**
 * One take's click grid, kept across a pause so a resumed take skips no clicks. `raw` keeps every strum
 * as heard, so the whole take can be placed again when the ear finds the real latency.
 */
export type Grid = { key: string; ears: { click: ClickEar; strum: StrumEar } | null; start: number; booked: number; raw: Raw[]; latency: number | null };

export const newGrid = (key: string): Grid => ({ key, ears: null, start: 0, booked: 0, raw: [], latency: null });

/** The click every `beat` seconds, the first of every `bar` accented, with `perClick` slots to strum on from each click to the next. */
type Metre = { beat: number; bar: number; perClick: number };

/**
 * Whether a strum belongs to the take: its nearest slot is the last click's or earlier (`in`), the slot
 * comes before the stretch's first click (`out`), or its click isn't booked yet (`early`). An early one
 * counts once that click is booked, and never if the take stops first. Asking about the click and not the
 * time is what keeps a late up strum: the click after it is often still unbooked when it is heard.
 */
function standing({ t, stretch }: Raw, latency: number, { beat, perClick }: Metre): 'in' | 'out' | 'early' {
  const slot = Math.round(((t - latency - stretch.start) * perClick) / beat);
  if (slot < stretch.from * perClick) return 'out';
  return slot < stretch.to * perClick ? 'in' : 'early';
}

/**
 * Plays the click on the context clock, finds the speaker-to-mic latency by hearing that click (ClickEar),
 * and hands each strum, latency taken off, to `strum`. Until the ear has heard the click the browser's own
 * latency stands in; with neither, strums wait unscored. Whenever the latency in use changes, `replace` gets
 * the whole take placed again, so one take never mixes two latencies. `tick` runs every scheduler wake with
 * the context time, the latency in use, the click's state and the quiet time since the last wake. Returns the stop.
 */
export function runGrid(
  graph: Graph,
  mic: Pick<typeof audioInput, 'onBlock'>,
  grid: Grid,
  metre: Metre,
  on: { strum: (heard: number) => void; replace: (heard: number[]) => void; tick: (now: number, latency: number, click: ClickState, quietMs: number) => void },
) {
  const { beat, bar } = metre;
  // A resume: windows the pause cut short would be finished with later audio, so they go.
  if (grid.ears) grid.ears.click.gap();
  grid.ears ??= { click: new ClickEar(graph.sampleRate, beat), strum: new StrumEar(graph.sampleRate) };
  const ears = grid.ears;
  // A resumed take carries on the same grid: the next click keeps its index, so a pause skips no clicks.
  let next = (grid.booked === 0 ? firstClick(graph, beat) : null) ?? graph.now() + LOOKAHEAD_SEC;
  grid.start = next - grid.booked * beat;
  const stretch: Stretch = { start: grid.start, from: grid.booked, to: grid.booked };
  /** Strums heard so far ahead that their click isn't booked yet. */
  let early: Raw[] = [];
  let lastSound = performance.now();
  let quietFrom = lastSound;
  const latency = () => ears.click.latency ?? graph.latency();
  // A resume restarts the clock, so a strum keeps its place among the clicks, not its time.
  const placed = (r: Raw, inUse: number) => r.t - inUse - r.stretch.start + grid.start;
  const tell = (r: Raw, inUse: number) => {
    const is = standing(r, inUse, metre);
    if (is === 'in') on.strum(placed(r, inUse));
    return is === 'early';
  };

  const book = () => {
    const now = graph.now();
    while (next < now + LOOKAHEAD_SEC) {
      // After a stalled timer the missed clicks would be booked in the past and play as one burst: skip them.
      if (next >= now) {
        graph.click(next, grid.booked % bar === 0);
        ears.click.expect(next);
      }
      stretch.to = ++grid.booked;
      next += beat;
    }
    const inUse = grid.latency;
    if (inUse !== null) early = early.filter((r) => tell(r, inUse));
    const t = performance.now();
    const quiet = t - lastSound >= QUIET_MS;
    on.tick(now, latency() ?? 0, ears.click.latency !== null ? 'heard' : ears.click.deaf ? 'deaf' : 'waiting', quiet ? t - quietFrom : 0);
    quietFrom = t;
  };
  const scheduler = setInterval(book, TICK_MS);
  book();

  const stop = mic.onBlock((block, _rate, at) => {
    ears.click.push(block, at);
    const now = latency();
    // outputLatency can drift by fractions of a ms; only a real change places the take again.
    if (now !== null && (grid.latency === null || Math.abs(now - grid.latency) > 0.001)) {
      grid.latency = now;
      on.replace(grid.raw.filter((r) => standing(r, now, metre) === 'in').map((r) => placed(r, now)));
      early = grid.raw.filter((r) => r.stretch === stretch && standing(r, now, metre) === 'early');
    }
    for (const t of ears.strum.push(block, at)) {
      lastSound = performance.now();
      const raw = { t, stretch };
      grid.raw.push(raw);
      if (grid.latency !== null && tell(raw, grid.latency)) early.push(raw);
    }
  });
  return () => {
    stop();
    clearInterval(scheduler);
  };
}
