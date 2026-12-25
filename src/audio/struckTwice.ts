/* Chords that two strums have named, clean or not. */
import { StruckChords } from './chordAnswer';
import type { Heard } from './chordHearer';
import { LATE_NAMED_BY_SEC } from './namedBy';

/**
 * A beginner's strum is often never clean, on a phone above all, and one messy strum can be misheard. So a chord counts when a second
 * strum names it too, right after or not. Both need a strong attack: a knock or a plucked note names a chord that is only ringing.
 */
export class StruckTwice {
  private readonly strums = new StruckChords();
  private readonly once = new Set<string>();

  /** The chord a second strum has just named, or null. Give it everything heard, in order. */
  take(h: Heard): string | null {
    const chord = this.strums.take(h, LATE_NAMED_BY_SEC);
    if (chord === null || !this.strums.strum.strong) return null;
    if (this.once.has(chord)) return chord;
    this.once.add(chord);
    return null;
  }

  /** The player says they can't play this one: start it again from no strums. */
  forget(chord: string) {
    this.once.delete(chord);
  }
}
