/* A hard strum thumps the guitar's body, which can spoil the engine's reading of its attack. The ring right after it says what was played. */
import { onlyThumped } from 'ear-engine';
import type { Heard } from './chordHearer';
import { MIN_RISE } from './placement';

/** The ring that answers for a strum is the one read right after it. Later the wrong note of a misplaced finger can have faded too. */
const SOON_SEC = 0.25;

export class Thumps {
  /** The last strum, if it was heard as no chord. When the engine took its swell for one more strum, the swell: a note that was played is in there too. */
  private strum: Heard | null = null;

  /** True when `h` is a ring that names the chord of the strum before it, and all that kept the strum from being named was its thump. */
  hear(h: Heard): boolean {
    if (h.source === 'strike') {
      const swell = h.rise !== undefined && h.rise < MIN_RISE;
      // A swell with no such strum before it belongs to one that was named.
      this.strum = h.chord === null && (!swell || this.strum) ? h : null;
      return false;
    }
    const { strum } = this;
    if (!strum?.detail || !h.detail || h.at < strum.at || h.at - strum.at >= SOON_SEC) return false;
    const asked = strum.detail.verdicts.find(([name]) => name === h.chord)?.[1];
    return !!asked && onlyThumped(strum.detail.ev, h.detail.ev, { voicing: asked.strings.map((s) => s.midi) }, asked.suspectStrings);
  }
}
