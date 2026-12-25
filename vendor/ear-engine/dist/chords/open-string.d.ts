import type { StrumEvidence } from './listener.js';
import { type SuspectString } from './strings.js';
import { type ChordTarget } from './voicings.js';
/** True when the loudest note on that string, from its open pitch to a few frets up, is the open one. */
export declare function ringsOpen(ev: Pick<StrumEvidence, 'seg' | 'fs' | 'tuneCents'>, target: Pick<ChordTarget, 'voicing'>, open: number): boolean;
/** A note on a string the shape leaves silent, below its lowest note, that isn't in the chord. */
export interface LowNote {
    string: number;
    open: number;
    midi: number;
}
/**
 * A wrong note sounding on a string the shape leaves silent: the A# that makes Dm a Bbmaj7, the F that makes Am an Fmaj7. The chord's
 * own notes are all there, so the whole-strum check passes. `sure` false: a sign of one, worth waiting for a longer window. `sure` true: its
 * pitch and its own overtones are both measured, or, where the fundamental is weak, enough partials that agree on one pitch. A note
 * already ringing before the strum and not played again, steady mains buzz, and a faint open low E are never sure. `open`: strings already
 * measured to ring open, which must not hide a fretted note above them.
 */
export declare function lowNote(ev: Pick<StrumEvidence, 'seg' | 'before' | 'fs' | 'tuneCents' | 'act'>, target: ChordTarget, sure: boolean, open?: readonly Pick<SuspectString, 'string'>[]): LowNote | null;
/** How a verdict names that note: the string by its open pitch, with the note itself when it isn't the open one. */
export declare const lowSuspect: (n: LowNote) => SuspectString;
