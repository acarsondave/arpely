import type { PitchTracker, StringTracker } from 'ear-engine';
import type { PitchListener } from './analysis';

/** One ear-engine tracker and whoever listens to it. It costs nothing while nobody does. */
export class Feed {
  private readonly tracker: PitchTracker | StringTracker;
  /** Owned by AudioInput and shared across sessions; read live so subscribing needs no wiring here. */
  private readonly listeners: ReadonlySet<PitchListener>;
  private readonly sampleRate: number;
  /** Samples the tracker has taken since its reset, which is where its frame times count from; null while nobody listens. */
  private taken: number | null = null;

  constructor(tracker: PitchTracker | StringTracker, listeners: ReadonlySet<PitchListener>, sampleRate: number) {
    this.tracker = tracker;
    this.listeners = listeners;
    this.sampleRate = sampleRate;
  }

  push(block: Float32Array, at: number) {
    if (this.listeners.size === 0) {
      this.taken = null;
      return;
    }
    // Audio from before anyone listened would smear the first frames of a new listener.
    if (this.taken === null) this.tracker.reset();
    const before = this.taken ?? 0;
    this.taken = before + block.length;
    // Frames go out on the context clock, the click's own, so a note can be timed against the beat. Worked out per
    // block: that clock runs on while the input sends nothing.
    const origin = at - before / this.sampleRate;
    this.tracker.push(block, (f) => {
      const frame = { ...f, time: origin + f.time };
      this.listeners.forEach((l) => l(frame));
    });
  }
}
