/*
 * The beat a count-in leads to, so the metronome's first click lands on it: "three, two, one", click. The count and the
 * metronome run on different clocks and start at different moments; all they share is when that beat is due.
 */

/** Past this long either side of it, a click has nothing to do with the count. */
const NEAR_MS = 2000;

let due = -Infinity;

/** Call as the drill opens: `at` is when the beat after the count's last falls, on Date.now(). */
export function countInto(at: number) {
  due = at;
}

/** Seconds to the count's beat, or to the first one after it that is at least `minSec` away. Null when no count led here. */
export function beatIn(minSec: number, beatSec: number): number | null {
  const left = due - Date.now();
  if (Math.abs(left) > NEAR_MS) return null;
  return left / 1000 + Math.max(0, Math.ceil((minSec - left / 1000) / beatSec)) * beatSec;
}
