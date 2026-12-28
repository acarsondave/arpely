/*
 * The beat a count-in leads to, so a drill's first click lands on it: "three, two, one", click. The count and the
 * drill's click run on different clocks and start at different moments; all they share is when that beat is due.
 */

/** A drill opens less than this ahead of its beat. */
const EARLY_MS = 500;
/** Past this long after it, a click has nothing to do with the count: the player pressed something. */
const LATE_MS = 600;
/** The least notice a first click needs to land on its beat. */
const SOON_SEC = 0.02;

let due = -Infinity;
let aloud = false;

/** Call as the drill opens: `at` is when the beat after the count's last falls, on Date.now(); `spoken` when the count was heard, not only seen. */
export function countInto(at: number, spoken: boolean) {
  due = at;
  aloud = spoken;
}

/** Whether the last count was heard, so a drill with clicks of its own to count in needs none. */
export const wasSpoken = () => aloud;

/** Seconds to the count's beat, or to the first one after it that is at least `minSec` away. Null when no count led here. */
export function beatIn(minSec: number, beatSec: number): number | null {
  const left = due - Date.now();
  if (left > EARLY_MS || left < -LATE_MS) return null;
  return left / 1000 + Math.max(0, Math.ceil((minSec - left / 1000) / beatSec)) * beatSec;
}

/** When to book a drill's first click on `clock`, so it is heard on the count's beat whatever its speaker's delay. Null when no count led here. */
export function firstClick(clock: { now: () => number; latency: () => number | null }, beatSec: number): number | null {
  const late = clock.latency() ?? 0;
  const left = beatIn(SOON_SEC + late, beatSec);
  return left === null ? null : clock.now() + left - late;
}
