/* Which strums prove a chord in setup, where no drill checks them. */
import type { Heard } from './chordHearer';
import { StruckTwice } from './struckTwice';
import { Strum } from './strum';

/** The chords a player proves they can play (setup): one clean strum of it, or two messy ones. */
export class ProvenChords {
  private readonly strum = new Strum();
  readonly twice = new StruckTwice();

  /** The chord this strum proves, or null. Give it everything heard, in order. */
  take(h: Heard): string | null {
    const again = this.twice.take(h);
    // A soft strum often turns clean only as it swells. However late that is, only its own chord still rings.
    const named = this.strum.name(h) ?? (h.source === 'strike' ? this.strum.chord : null);
    return h.grade === 'clean' && h.chord === named ? named : again;
  }
}
