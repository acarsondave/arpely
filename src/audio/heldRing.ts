/* Tells a chord ringing on from the first few milliseconds of the next strum. */
import type { Heard } from './chordHearer';

/** A ringing chord waits this long before it is reported: the listener reports a strike about 0.12 s after it begins. */
const HOLD_SEC = 0.2;
/** A strike that begins by this long after a ringing chord's window ended may have been in the window: onsets are only this exact. */
const EDGE_SEC = 0.06;

/**
 * Keeps a ringing chord back until it is known whether a strum began just as its window ended. A strike is
 * reported late, so the re-check can land on a strum's start and name it from too little sound. If that
 * strum then settles as another chord, the ring was a misreading of it.
 */
export class HeldRing {
  private ring: { heard: Heard; end: number } | null = null;

  /** Takes the strums that settled with a block and the onsets of the strikes still open; `now` is in stream seconds. */
  pass(settled: Heard[], openStrikes: number[], now: number): { heard: Heard[]; misread: Heard[] } {
    const heard: Heard[] = [];
    const misread: Heard[] = [];
    for (const h of settled) {
      const end = (this.ring?.end ?? 0) + EDGE_SEC;
      const wrong = h.source === 'strike' && h.at < end && h.chord !== null && h.chord !== this.ring?.heard.chord;
      (wrong ? misread : heard).push(...this.release());
      if (h.source === 'sustain' && h.chord !== null) this.ring = { heard: h, end: h.detail?.ev.time ?? now };
      else heard.push(h);
    }
    const end = this.ring?.end ?? 0;
    if (now >= end + HOLD_SEC && !openStrikes.some((at) => at < end + EDGE_SEC)) heard.push(...this.release());
    return { heard, misread };
  }

  /** Lets go of the ringing chord being held, if any. */
  release(): Heard[] {
    const held = this.ring ? [this.ring.heard] : [];
    this.ring = null;
    return held;
  }
}
