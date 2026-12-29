/* A hard strum thumps the guitar's body, which can spoil the engine's reading of its attack. The ring right after it says what was played. */
import { onlyThumped } from 'ear-engine';
import type { Heard } from './chordHearer';
import { MIN_RISE } from './placement';

/** The ring that answers for a strum is the one read right after it. Later the wrong note of a misplaced finger can have faded too. */
const SOON_SEC = 0.25;

export class Thumps {
  /** The last strum, if it was heard as no chord. */
  private strum: Heard | null = null;

  /** True when `h` is a ring that names the chord of the strum before it, and all that kept the strum from being named was its thump. */
  hear(h: Heard): boolean {
    // A swell has no attack, so no thump either.
    if (h.source === 'strike') this.strum = h.chord === null && (h.rise ?? Infinity) >= MIN_RISE ? h : null;
    const { strum } = this;
    if (h.source === 'strike' || !strum?.detail || !h.detail || h.at < strum.at || h.at - strum.at >= SOON_SEC) return false;
    const asked = strum.detail.verdicts.find(([name]) => name === h.chord)?.[1];
    return !!asked && onlyThumped(strum.detail.ev, h.detail.ev, { voicing: asked.strings.map((s) => s.midi) }, asked.suspectStrings);
  }
}
