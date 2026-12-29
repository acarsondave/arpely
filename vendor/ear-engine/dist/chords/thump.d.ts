import type { StrumEvidence } from './listener.js';
import type { SuspectString } from './strings.js';
import type { ChordTarget } from './voicings.js';
type Sound = Pick<StrumEvidence, 'seg' | 'fs' | 'tuneCents'>;
/**
 * True when every note in `struck` that the chord doesn't hold has died away in `ring`, the evidence of the same strum a moment later:
 * what spoiled the attack was the thump. False when one still sounds, or when there is no sound to compare.
 */
export declare function onlyThumped(struck: Sound, ring: Sound, { voicing }: Pick<ChordTarget, 'voicing'>, suspects?: readonly SuspectString[]): boolean;
export {};
