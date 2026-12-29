import { onlyTwoStrings } from 'ear-engine';
import type { Heard } from './chordHearer';

/**
 * Whether the strum named as a chord is only two strings and their overtones. For the ear quiz's chords (F, G, Am, Em, Dm). Not for setup:
 * D7 and Fmaj7 with a string muted often pass for two strings, and there they would stop counting.
 */
export function isTwoStrings({ chord, source, detail }: Heard): boolean {
  const strings = detail?.verdicts.find(([name]) => name === chord)?.[1].strings;
  return !!detail && !!strings && onlyTwoStrings(detail.ev, { voicing: strings.map((s) => s.midi) }, source === 'strike');
}
