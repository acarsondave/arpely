import { decodeNotes, type DecodeParams, type ModelOutput } from './decode.js';
import { type ContourOptions, type RefineOptions } from './refine.js';
import { type AbstainEvent, type ModelProvenance, type PitchClassFrame, type PitchedNoteEvent, type TranscriptionResult } from '../events.js';
/** Pinned model identity. `loadNodeRuntime` refuses other bytes unless told to allow them. */
export declare const BASIC_PITCH_MODEL: ModelProvenance;
/** Anything that can run the Basic Pitch network on one window. ONNX Runtime (node/web) adapters implement this. */
export interface BasicPitchRuntime {
    /** `window` holds WINDOW_SAMPLES (43844) samples at 22.05 kHz. Returns FRAMES_PER_WINDOW rows. */
    run(window: Float32Array): Promise<{
        note: Float32Array;
        onset: Float32Array;
        contour: Float32Array;
    }>;
    readonly description: string;
}
/**
 * Parameter bundles. `upstream` = Basic Pitch's own decoder defaults (parity-tested against the Python code).
 * `guitar` = values chosen on the GuitarSet dev players (player-disjoint from the held-out players that confirm them):
 * no melodia trick, higher onset threshold, shorter min note, tight end-of-note tolerance, octave-partial suppression,
 * and a sub-bin contour with the fitted -27.4 cent bias correction. Numbers: README / docs/DECISIONS.md.
 */
export type Profile = 'upstream' | 'guitar';
export declare const GUITAR_PROFILE: {
    decode: Partial<DecodeParams>;
    refine: RefineOptions;
    contour: ContourOptions;
};
export interface TranscribeOptions extends Partial<DecodeParams> {
    /** Parameter bundle; explicit options below override it. Default 'upstream'. */
    profile?: Profile;
    /** Extra post-processing steps (merged over the profile's). */
    refine?: RefineOptions;
    /** Sub-bin contour + fitted bias (replaces `contourOffsetBins` when set). */
    contour?: ContourOptions;
    /** Drop notes whose confidence is below this. Default 0 (keep everything; filter downstream). */
    minConfidence?: number;
    /**
     * Added to contour bins before converting to cents. 0 = upstream behaviour. -1 applies the
     * "minus one bin" correction from research experiment E1 (a ~33 cent upward bias was measured on
     * synthetic tones and two vocal clips). Experimental: not a validated general fix.
     */
    contourOffsetBins?: number;
    /** Emit pitch-class frames every N seconds (0 = off). Default 0. */
    chromaStepSec?: number;
    /** Emit `silence` abstain events for quiet stretches at least this long (s). 0 = off. Default 0.5. */
    silenceMinSec?: number;
    /** Silence threshold, RMS. Default 1e-4 (-80 dBFS). */
    silenceRms?: number;
    /** Model identity to record in provenance. */
    model?: ModelProvenance;
}
/** Run the network over the whole signal with upstream's overlapping-window schedule and unwrap. */
export declare function runBasicPitch(audio22k: Float32Array, runtime: BasicPitchRuntime): Promise<ModelOutput>;
export declare function notesToEvents(raw: ReturnType<typeof decodeNotes>, nFrames: number, opts?: TranscribeOptions, out?: ModelOutput): PitchedNoteEvent[];
/** Fold the note-activation posteriorgram into 12 pitch classes at a coarse step. No chord labels. */
export declare function chromaFrames(out: ModelOutput, stepSec: number): PitchClassFrame[];
export declare function silenceEvents(x: Float32Array, sr: number, minSec: number, rmsThreshold: number): AbstainEvent[];
/**
 * Polyphonic transcription of a whole mono signal (any sample rate; resampled to 22.05 kHz).
 * Offline: the network needs full 2 s windows, so this is "near-real-time by chunks", not a
 * causal streaming transcriber.
 */
export declare function transcribe(mono: Float32Array, sampleRate: number, runtime: BasicPitchRuntime, opts?: TranscribeOptions): Promise<TranscriptionResult>;
