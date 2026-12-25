/**
 * Guitar-oriented post-processing of Basic Pitch decoder output. Every step is optional, individually
 * measured on GuitarSet (dev split tuned, held-out split confirmed: see README + bench), and keeps
 * upstream behaviour when its option is off. See docs/DECISIONS.md for what was tried and rejected.
 */
import { type ModelOutput, type RawNote } from './decode.js';
export interface RefineOptions {
    /**
     * Onset gating by an independent onset detector (spectral flux). Candidates with onset-head strength in
     * [onsetWeak, onsetStrong) are kept only when a detector onset lies within `fluxTolSec`; candidates >= onsetStrong are kept.
     * Needs the decoder to run with onsetThreshold = onsetWeak (done by `transcribe`).
     */
    gate?: {
        onsetStrong: number;
        onsetWeak: number;
        fluxTolSec: number;
        keepNoOnset: boolean;
    };
    /** Drop a note that is an octave/harmonic partial of a stronger simultaneous lower note. */
    harmonics?: {
        /** Interval classes (semitones above the fundamental) treated as partials, e.g. [12, 19, 24]. */
        intervals: number[];
        /** Drop if amplitude < ratio * fundamental amplitude. */
        ratio: number;
        onsetTolFrames: number;
        /** Minimum fraction of the upper note's frames that overlap the fundamental. */
        minOverlap: number;
    };
    /** Same idea for sub-octave ghosts: drop a note whose interval below a stronger note is in `intervals`. */
    subharmonics?: {
        intervals: number[];
        ratio: number;
        onsetTolFrames: number;
        minOverlap: number;
    };
    /** Drop notes shorter than this many model frames (after all other steps). */
    minFrames?: number;
}
export interface RefinedNote extends RawNote {
    /** Sub-bin pitch deviation from nominal MIDI, cents, per frame; bias-corrected. Replaces `bends` when present. */
    centsContour?: Float32Array;
}
export interface ContourOptions {
    /** Added to every cents value (fitted constant bias correction, negative = lower). */
    biasCents: number;
    /** Parabolic interpolation around the per-frame argmax instead of whole-bin steps. */
    interpolate: boolean;
}
export declare function gateByOnsets<T extends RawNote>(notes: T[], onsetTimesSec: number[], nFrames: number, g: NonNullable<RefineOptions['gate']>): T[];
export declare function suppressPartials<T extends RawNote>(notes: T[], h: NonNullable<RefineOptions['harmonics']>, below?: boolean): T[];
/** Apply the enabled steps in a fixed order: gate -> harmonics -> subharmonics -> min length. */
export declare function refineNotes<T extends RawNote>(notes: T[], out: ModelOutput, onsetTimesSec: number[] | null, o: RefineOptions): T[];
/**
 * Per-frame pitch deviation in cents from the contour posteriorgram. Upstream picks the argmax bin (33.3 c steps)
 * inside a Gaussian-weighted window; with `interpolate`, a parabola through the argmax and its neighbours gives sub-bin values.
 * `biasCents` is the fitted constant correction for the known one-bin-high reading.
 */
export declare function refinedContour(out: ModelOutput, n: RawNote, c: ContourOptions): Float32Array;
export declare const FRAME_SEC: number;
