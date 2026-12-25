/**
 * Reduced motion steps the line instead of gliding it. How many slots a step takes: a bar, or the largest part of one
 * that keeps the playhead and the next two slots in the `room` right of where it starts.
 */
export function stepSlots(bar: number, room: number, px: number) {
  const fit = Math.floor(room / px) - 2;
  for (let n = bar; n > 1; n--) if (bar % n === 0 && n <= fit) return n;
  return 1;
}
