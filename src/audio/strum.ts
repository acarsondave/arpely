/* One strum followed from its attack into its ring, to name its chord where no drill checks it. */
import { attacked, isStrong } from './attack';
import type { Heard } from './chordHearer';

/** How long after its attack a strum can still be named: its ring is first checked about 0.2 s in. */
const NAMED_BY_SEC = 0.45;

/** A weaker jump this soon after a strong attack is the same strum still crossing the strings, not a new one. */
const SAME_STRUM_SEC = 0.2;

/**
 * Follows one strum from its attack. On a real guitar the attack is often too rough to name, and the chord is clear
 * only once it settles, as a swell or as the first check of the ring. That may name the strum when the attack was
 * strong and named nothing, or back up the chord it did name. Any other ring belongs to something older.
 */
export class Strum {
  private at = -Infinity;
  /** The chord this strum has been named, if any. */
  chord: string | null = null;
  strong = false;

  /** Whether this is the start of a new strum. */
  begins(h: Heard): boolean {
    const soon = h.at >= this.at && h.at - this.at <= SAME_STRUM_SEC;
    return attacked(h) && !(this.strong && soon && h.rise !== undefined && !isStrong(h));
  }

  /** The chord this names for the strum it belongs to, or null. */
  name(h: Heard): string | null {
    if (this.begins(h)) {
      this.at = h.at;
      this.chord = h.chord;
      this.strong = isStrong(h);
      return h.chord;
    }
    if (!this.strong || h.at < this.at || h.at - this.at > NAMED_BY_SEC) return null;
    this.chord ??= h.chord;
    return h.chord === this.chord ? h.chord : null;
  }

  /** Strings heard ringing: the chord's own and, after a strong attack, open ones outside it. */
  rang(h: Heard): number {
    return (h.rang ?? 0) + (this.strong ? (h.ringing?.suspects.length ?? 0) : 0);
  }
}
