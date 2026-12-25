/**
 * How a released sheet settles so it leaves at the finger's speed: the `--ease-out` token starts at
 * `steep` times its average pace, so the settle takes as long as that start needs to match `speed`
 * (px/ms toward the target), within `[shortest, longest]`. When the finger was slower than even the longest
 * settle's average pace, the curve's start is flattened to that average (`lift` 1) rather than below it: a
 * start slower than the average would read as ease-in.
 * `lift` is the curve's starting slope relative to its average, between 1 and `steep`.
 */
export function settle(speed: number, distance: number, steep: number, shortest: number, longest: number): { ms: number; lift: number } {
  if (distance <= 0) return { ms: shortest, lift: steep };
  const ms = speed > 0 ? Math.min(longest, Math.max(shortest, (steep * distance) / speed)) : longest;
  return { ms, lift: Math.min(steep, Math.max(1, (Math.max(0, speed) * ms) / distance)) };
}
