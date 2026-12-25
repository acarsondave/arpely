/**
 * TypeScript port of the note decoding in Spotify's Basic Pitch (Apache-2.0):
 * `output_to_notes_polyphonic`, `get_infered_onsets`, `get_pitch_bends`, `model_frames_to_time`
 * from basic_pitch/note_creation.py at commit fa5997af0a8210982619003269994a1be25eddf3.
 * See NOTICE. Behaviour is checked against the Python code in test/parity.test.ts.
 *
 * Deviations from upstream (all deliberate, listed so nobody is surprised):
 *  1. Silence: upstream divides by max(frame_diff)=0 -> NaN; here the inferred-onset term is zero.
 *  2. Output notes are sorted by (onset, midi); upstream returns them in decode order.
 *  3. Pitch-bend sampling is kept in contour bins (1/3 semitone) exactly as upstream; the cents
 *     conversion and the optional one-bin offset live in basic-pitch.ts, not here.
 */
export declare const SAMPLE_RATE = 22050;
export declare const FFT_HOP = 256;
export declare const N_NOTE_BINS = 88;
export declare const CONTOUR_BINS_PER_SEMITONE = 3;
export declare const N_CONTOUR_BINS: number;
export declare const MIDI_OFFSET = 21;
export declare const WINDOW_SAMPLES: number;
export declare const FRAMES_PER_WINDOW: number;
export declare const OVERLAP_FRAMES = 30;
/** Row-major matrices: value (t, f) at t * cols + f. */
export interface ModelOutput {
    nFrames: number;
    note: Float32Array;
    onset: Float32Array;
    contour: Float32Array;
}
export interface DecodeParams {
    onsetThreshold: number;
    frameThreshold: number;
    /** Minimum note length in model frames (11 = 127.7 ms). */
    minNoteLen: number;
    inferOnsets: boolean;
    melodiaTrick: boolean;
    energyTol: number;
    minFreqHz?: number;
    maxFreqHz?: number;
}
export declare const DEFAULT_DECODE_PARAMS: DecodeParams;
export interface RawNote {
    startFrame: number;
    endFrame: number;
    midi: number;
    amplitude: number;
    /** Onset-head value (after inferred-onset fusion) at the start frame; 0 for notes found by the melodia trick (no onset peak). */
    onsetStrength: number;
    /** Per-frame pitch bend in contour bins (1/3 semitone) relative to the note's own bin. */
    bends: Int32Array;
}
export declare function modelFramesToTime(nFrames: number): Float64Array;
export declare function decodeNotes(out: ModelOutput, p?: DecodeParams): RawNote[];
