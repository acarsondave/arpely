import type { StrumEvidence } from './listener.js';
import type { ChordTarget } from './voicings.js';
/** True when `rival` holds every note of `target` plus at least one more, and one of those added notes is silent. */
export declare function ownNoteSilent(ev: StrumEvidence, target: ChordTarget, rival: ChordTarget): boolean;
/**
 * True when nothing but an open string `target` leaves out can be what makes `rival` look likely. A string's fifth harmonic is a major third, so the
 * low E ringing under D sounds a G# nobody played, and E7 fits. The rival is ruled out when its root is such a string and its third is silent
 * everywhere below that harmonic. The target's own third must sound there: without it an Em, which sounds a G# too, would pass for E.
 */
export declare function thirdIsOvertone(ev: StrumEvidence, target: ChordTarget, rival: ChordTarget): boolean;
