/* A hard strum thumps the guitar's body, which can spoil the engine's reading of its attack. The ring right after it says what was played. */
import { onlyThumped } from 'ear-engine';
import type { Heard } from './chordHearer';
import { MIN_RISE } from './placement';

/** The ring that answers for a strum is the one read right after it. Later the wrong note of a misplaced finger can have faded too. */
const SOON_SEC = 0.25;

export class Thumps {
  /** The last strum, if it was heard as no chord: its attack, then any swells of it that the engine took for more strums. */
  private strum: Heard[] = [];

  /** True when `h` is a ring that names the chord of the strum before it, and all that kept the strum from being named was its thump. */
  hear(h: Heard): boolean {
    if (h.source === 'strike') {
      const swell = h.rise !== undefined && h.rise < MIN_RISE;
      if (h.chord !== null || (swell && !this.strum.length)) this.strum = [];
      else this.strum = swell ? [...this.strum, h] : [h];
      return false;
    }
    const last = this.strum.at(-1);
    return !!last && h.at >= last.at && h.at - last.at < SOON_SEC && this.strum.every((part) => faded(part, h));
  }
}

/** Whether every note of `part` that the chord of `ring` doesn't hold is gone from `ring`. */
function faded(part: Heard, ring: Heard): boolean {
  const asked = part.detail?.verdicts.find(([name]) => name === ring.chord)?.[1];
  return !!part.detail && !!ring.detail && !!asked && onlyThumped(part.detail.ev, ring.detail.ev, { voicing: asked.strings.map((s) => s.midi) }, asked.suspectStrings);
}
