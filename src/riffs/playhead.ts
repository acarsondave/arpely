import { hear, miss, type Follow } from './follow';

/*
 * Which step a note answers. The mic names a note about 0.1 s after it was played, and by then the playhead
 * may be on the next step, so a note is placed by when it was played (docs/DECISIONS.md, 2026-12-24).
 * Places are in slots since the clock's first one and run on over the laps, like the clock's `exact`. The windows
 * below are in `grain`s, the slots between the riff's closest notes, so a bar cut finer isn't judged tighter.
 */

/** A step is over once the playhead is this far past it. */
const LATE = 0.75;
/** Until the clock gives the step in hand up, it still takes its own pitch this far past it. */
const LATEST = 1;
/** A pitch only the step after this one asks for is that step's, played early, from this far ahead of it. */
const AHEAD = 0.5;
/**
 * A pitch the step in hand and the next one both ask for is the next one's from this many seconds ahead of it: the first
 * was skipped. It is about the time a note takes to be named, which is where the clock alone used to draw the line.
 */
const REPEAT_SEC = 0.11;
/** A pitch neither asks for is no slip on a step when it was played further ahead of it than this. */
const EARLY = 0.25;
/** The playhead alone gives a step up this many seconds later still: a note played in time may not have been named yet. */
export const NAMING_SEC = 0.2;

/** The follower's pass when the clock started, the stretch it loops over, how long a slot lasts, and the riff's grain (count.ts grainOf). */
export type Laps = { from: number; span: readonly [number, number]; slotSec: number; grain: number };

const placeOf = (f: Follow, { from, span }: Laps) => (f.passes - from) * (span[1] - span[0]) + (f.steps[f.at]?.t ?? Infinity) - span[0];
const wants = (f: Follow, midi: number) => !!f.steps[f.at]?.notes.some((n) => n.midi === midi);

/** Misses every step that was over at `slots`, over as many passes as it takes: a tab that slept can wake many laps on. */
export function sweep(f: Follow, slots: number, laps: Laps): Follow {
  let next = f;
  while (slots > placeOf(next, laps) + LATE * laps.grain) next = miss(next);
  return next;
}

/** A note played at `slots`, and when it is a right one, how far past its step that was. */
export function hearAt(f: Follow, midi: number, slots: number, laps: Laps): { follow: Follow; late?: number } {
  const lap = laps.span[1] - laps.span[0];
  // Nearer a chord nobody checks than the step: part of that chord, neither the step's note nor a slip on it.
  const chord = (g: Follow) => f.free.some((t) => {
    const past = (((slots - (t - laps.span[0])) % lap) + lap) % lap;
    return Math.min(past, lap - past) < Math.abs(placeOf(g, laps) - slots);
  });
  const right = (g: Follow) => (chord(g) ? { follow: f } : { follow: hear(g, midi), late: slots - placeOf(g, laps) });
  if (wants(f, midi) && slots <= placeOf(f, laps) + LATEST * laps.grain) {
    const after = miss(f);
    const early = Math.min(AHEAD * laps.grain, REPEAT_SEC / laps.slotSec);
    return right(wants(after, midi) && slots >= placeOf(after, laps) - early ? after : f);
  }
  const due = sweep(f, slots, laps);
  if (wants(due, midi)) return right(due);
  const next = miss(due);
  if (wants(next, midi) && slots >= placeOf(next, laps) - AHEAD * laps.grain) return right(next);
  const ahead = placeOf(due, laps) - slots;
  return { follow: !chord(due) && ahead <= EARLY * laps.grain ? hear(due, midi) : due };
}
