/* Which strums answer a question in the ear quiz. Setup counts these too (struckTwice.ts). */
import type { Heard } from './chordHearer';
import { Strum } from './strum';
import { onlyTwoStrings } from './twoStrings';

/** Strings that must ring for a partial strum to answer. A lone open B or high E reads as a partial G or C on one or two. */
const MIN_RANG = 3;

/**
 * The chords strummed as answers, once per strum. A chord already ringing can be the answer to the question before, so without a strong
 * attack it says nothing. A messy strum answers, or a strong one clean but for open strings; one or two brushed strings don't. */
export class StruckChords {
  readonly strum = new Strum();
  private answered = false;

  /** The chord this answers with, or null. Give it everything heard, in order. */
  take(h: Heard, namedBy?: number): string | null {
    if (this.strum.begins(h)) this.answered = false;
    const chord = this.strum.name(h, namedBy);
    if (chord === null || this.answered || (h.grade !== 'clean' && !(h.onlyRinging && this.strum.strong) && this.strum.rang(h) < MIN_RANG) || onlyTwoStrings(h)) return null;
    this.answered = true;
    return chord;
  }
}
