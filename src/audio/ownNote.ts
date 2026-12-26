import type { PitchFrame } from 'ear-engine';

/** A speaker 0.4 s late, about the worst over Bluetooth, is done with the app's note this long after the turn opens. */
const WAIT_SEC = 0.35;
/** A string fades slower than this, in dB a second. What a room leaves of a note cut off falls faster. */
const FALL_DB = 40;
/** A held note has to be there this long: as another note comes in over it, the listener still names the old one. */
const STEADY_SEC = 0.05;

/**
 * Tells the app's own last note from the player's when a slow speaker is still playing it as the turn opens. Browsers
 * don't all say how late the speaker is. The app's note stops by itself, so one at its pitch counts only once it has
 * outlasted that; every other note counts at once. In a phrase that starts on it too, the phrase's next note also proves it.
 */
export class OwnNote {
  private readonly midi: number;
  private readonly next: number;
  private opened: number | null = null;
  private last = 0;
  /** The level, let down no faster than a string fades. */
  private level = 0;
  /** A note at the app's pitch that may still be the app's, and since when it has plainly been held. */
  private waiting: number | null = null;
  private since: number | null = null;

  /** `next` is what the player is to play after it, if they start on it too. */
  constructor(midi: number, next = NaN) {
    this.midi = midi;
    this.next = next;
  }

  /** `heard` is the note a listener has just reported and `ringing` the one it still hears. Returns the player's notes to judge. */
  pass({ time, rms, midiFloat }: Readonly<PitchFrame>, heard: number | null, ringing: number | null): number[] {
    // Another mic brings another clock.
    if (this.opened === null || time < this.last) [this.opened, this.level] = [time, 0];
    this.level = Math.max(rms, this.level * 10 ** ((FALL_DB / 20) * (this.last - time)));
    this.last = time;
    const over = time >= this.opened + WAIT_SEC;
    if (heard !== null) {
      const before = heard === this.next ? this.waiting : null;
      this.waiting = over || Math.abs(heard - this.midi) >= 1 ? null : heard;
      this.since = null;
      return this.waiting !== null ? [] : before !== null ? [before, heard] : [heard];
    }
    if (ringing === null) this.waiting = null;
    const mine = this.waiting;
    this.since = mine !== null && midiFloat !== null && Math.abs(midiFloat - mine) < 1 && rms >= 0.7 * this.level ? (this.since ?? time) : null;
    if (!over || this.since === null || mine === null || time < this.since + STEADY_SEC) return [];
    this.waiting = null;
    return [mine];
  }
}
