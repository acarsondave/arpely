/**
 * Puts a listener that counts time in the samples it has seen on the context clock. After a gap in the mic
 * (a pause, a throttled tab) that count runs behind the clock, so the listener has to start afresh.
 */
export class SampleClock {
  /** Context time of the first sample since the last gap: the listener's times count from there. */
  origin = 0;
  /** Context time the next block starts at if the mic runs on without a gap. */
  private next: number | null = null;

  /** Takes in the next block. True when audio is missing before it, and for the first: reset the listener. */
  gap(block: Float32Array, sampleRate: number, at: number): boolean {
    const length = block.length / sampleRate;
    const gap = this.next === null || Math.abs(at - this.next) > length / 2;
    if (gap) this.origin = at;
    this.next = at + length;
    return gap;
  }
}
