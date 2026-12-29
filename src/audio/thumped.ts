/* A hard strum thumps the guitar's body, which can spoil the engine's reading of its attack. The ring right after it says what was played. */
import { onlyThumped } from 'ear-engine';
import type { Heard } from './chordHearer';
import { MIN_RISE } from './placement';

/** The ring that answers for a strum is the one read right after it. Later the wrong note of a misplaced finger can have faded too. */
const SOON_SEC = 0.25;

/** In a changes drill, finds the strums that only their own thump kept from being named. */
export class Thumps {
  /** The attack of the last strum, if it was heard as no chord. */
  private strum: Heard | null = null;
  /** A strum was heard as a chord that is neither of the two in this change. Until one of them is, a ring may still be that chord's. */
  private astray = false;

  /** True when `h` is a ring that names `to` right after such a strum. The change is from `from` to `to`. */
  hear(h: Heard, from: string | undefined, to: string): boolean {
    if (h.source === 'strike') {
      // The engine can take a strum's swell for one more strum. The attack stays the evidence: a note played wrong may be gone by the swell.
      if (h.chord === null && h.rise !== undefined && h.rise < MIN_RISE) return false;
      if (h.chord !== null) this.astray = h.chord !== from && h.chord !== to;
      this.strum = h.chord === null && !this.astray ? h : null;
      return false;
    }
    const { strum } = this;
    if (h.chord !== to || !strum?.detail || !h.detail || h.at < strum.at || h.at - strum.at >= SOON_SEC) return false;
    const asked = strum.detail.verdicts.find(([name]) => name === to)?.[1];
    // A strum that fits another chord better was no thump.
    if (!asked || asked.verdict === 'reject') return false;
    return onlyThumped(strum.detail.ev, h.detail.ev, { voicing: asked.strings.map((s) => s.midi) }, asked.suspectStrings);
  }
}
