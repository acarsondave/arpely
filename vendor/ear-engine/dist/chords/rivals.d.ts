import type { StrumEvidence } from './listener.js';
import type { ChordTarget } from './voicings.js';
/** True when `rival` holds every note of `target` plus at least one more, and one of those added notes is silent. */
export declare function ownNoteSilent(ev: StrumEvidence, target: ChordTarget, rival: ChordTarget): boolean;
