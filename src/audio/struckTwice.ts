/* Chords that two strums have named, clean or not. */
import { StruckChords } from './chordAnswer';
import type { Heard } from './chordHearer';

/**
 * A beginner's strum is often never clean, on a phone above all. One messy strum can be misheard, so a chord counts
 * when a second strum names it too, with other chords between them or not. Both need a strong attack: a knock or a
 * plucked note over a ringing chord names that chord again without anyone strumming it.
 */
export class StruckTwice {
  private readonly strums = new StruckChords();
  private readonly once = new Set<string>();

  /** The chord a second strum has just named, or null. Give it everything heard, in order. */
  take(h: Heard): string | null {
    const chord = this.strums.take(h);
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
