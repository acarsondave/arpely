import type { StrumEvidence } from './listener.js';
import type { ChordTarget } from './voicings.js';
/**
 * True when a strum heard as `target` is two strings and their overtones: one of the chord's notes is missing and few of its strings
 * sound, or two strings make it all. `struck`: the evidence is a strike. By the ring a chord's high overtones are gone, and with them
 * the sign of a third string, so there only the missing note counts.
 *
 * Some two-string plucks still pass, and a chord whose muted strings leave only two of its notes doesn't.
 * Made for F, G, Am, Em and Dm: D7 and Fmaj7 with one string muted are often refused (docs/STRICTNESS-POLICY.md).
 */
export declare function onlyTwoStrings({ seg, fs, tuneCents }: Pick<StrumEvidence, 'seg' | 'fs' | 'tuneCents'>, { voicing }: Pick<ChordTarget, 'voicing'>, struck: boolean): boolean;
