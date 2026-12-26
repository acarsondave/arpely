import type { PitchFrame } from 'ear-engine';

/** A speaker 0.4 s late, about the worst over Bluetooth, is done with the app's note this long after the turn opens. */
const WAIT_SEC = 0.35;
/** Below this share of the loudest since then, what is left of a note is the room's echo of it. */
const FADED = 0.25;

/**
 * Tells the app's own last note from the player's when a slow speaker is still playing it as the turn opens. Browsers
 * don't all say how late the speaker is. The app's note stops by itself, so one at its pitch counts only once it has
 * outlasted that; every other note counts at once.
 */
export class OwnNote {
  private readonly midi: number;
  private opened: number | null = null;
  private loudest = 0;
  /** A note at the app's pitch that may still be the app's. */
  private waiting: number | null = null;

  constructor(midi: number) {
    this.midi = midi;
  }

  /** `heard` is the note a listener has just reported and `ringing` the one it still hears. Returns the player's note to judge, if any. */
  pass({ time, rms }: Readonly<PitchFrame>, heard: number | null, ringing: number | null): number | null {
    this.opened ??= time;
    this.loudest = Math.max(this.loudest, rms);
    const over = time >= this.opened + WAIT_SEC;
    if (heard !== null) {
      this.waiting = over || Math.abs(heard - this.midi) >= 1 ? null : heard;
      return this.waiting === null ? heard : null;
    }
    if (ringing === null) this.waiting = null;
    if (this.waiting === null || !over || rms < FADED * this.loudest) return null;
    const mine = this.waiting;
    this.waiting = null;
    return mine;
  }
}
