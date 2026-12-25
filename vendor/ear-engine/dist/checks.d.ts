import type { PitchFrame } from './events.js';
/**
 * Module 3: pitch-check helpers for apps ("did they sing/play the target?").
 * Pure functions over PitchFrame-like input; no audio, no DOM.
 */
export interface PitchTarget {
    /** Exact note (octave matters unless `octave: 'any'`). MIDI number, 69 = A4. */
    midi?: number;
    /** Pitch class only (0 = C ... 11 = B). Octave is ignored. */
    pitchClass?: number;
}
export interface PitchCheckOptions {
    /** Accept within +- this many cents. Default 50. */
    toleranceCents?: number;
    /** 'exact' needs the right octave; 'any' accepts any octave (e.g. a voice an octave lower). Default: 'exact' for `midi` targets, 'any' for `pitchClass` targets. */
    octave?: 'exact' | 'any';
    /** Frames below this confidence abstain. Default 0. */
    minConfidence?: number;
}
export type PitchVerdict = 'match' | 'miss' | 'abstain';
export interface PitchCheck {
    verdict: PitchVerdict;
    /** Signed deviation from the target in cents (positive = sharp). With octave 'any', measured to the nearest octave of the target. null on abstain. */
    centsOff: number | null;
    /** Octaves away from the target (only with octave 'any'; 0 = same octave). */
    octaveShift: number | null;
    /** Why we abstained, or a short explanation of a miss. */
    reason: string | null;
}
type PitchLike = Pick<PitchFrame, 'midiFloat' | 'confidence' | 'abstain'>;
export declare function checkPitch(frame: PitchLike, target: PitchTarget, opts?: PitchCheckOptions): PitchCheck;
/** Is the interval from `fromMidi` to `toMidi` the expected number of semitones, within tolerance? Inputs may be fractional. */
export declare function checkInterval(fromMidi: number, toMidi: number, expectedSemitones: number, toleranceCents?: number): {
    match: boolean;
    centsOff: number;
};
export interface StableNoteOptions {
    /** Window the pitch must be steady over, seconds. Default 0.3. */
    windowSec?: number;
    /** 90th-percentile deviation from the window median allowed, cents. Default 35. */
    maxSpreadCents?: number;
    /** Fraction of window frames that must be pitched (not abstaining). Default 0.8. */
    minVoicedFraction?: number;
    minConfidence?: number;
    /** Frames needed in the window at all. Default 3. */
    minFrames?: number;
}
export interface StableNoteStatus {
    stable: boolean;
    /** Why not stable: 'too-few-frames' | 'window-short' | 'too-much-abstention' | 'unsteady'. */
    reason: string | null;
    midi: number | null;
    /** Median pitch over the window, fractional MIDI. */
    medianMidiFloat: number | null;
    /** Median's offset from `midi`, cents. */
    centsFromNearest: number | null;
    spreadCents: number | null;
    voicedFraction: number;
}
/** Pure form: judge a list of frames already restricted to the window of interest. */
export declare function stableNoteStatus(frames: PitchFrame[], opts?: StableNoteOptions): StableNoteStatus;
/** Streaming form: keeps the trailing window itself. */
export declare class StableNoteDetector {
    private frames;
    private readonly windowSec;
    private readonly opts;
    constructor(opts?: StableNoteOptions);
    push(frame: PitchFrame): StableNoteStatus;
    reset(): void;
}
export interface HoldOptions extends StableNoteOptions, PitchCheckOptions {
    /** How long the target must be held (stable AND matching), seconds. Default 0.5. */
    holdSec?: number;
    /** Tolerate non-matching/abstaining frames for up to this long without resetting the hold (breaths, consonants, a pluck's noisy attack). Default 0 = any bad frame resets. */
    graceSec?: number;
}
export interface HoldState {
    state: 'idle' | 'holding' | 'achieved';
    heldSec: number;
    check: PitchCheck | null;
    stable: StableNoteStatus;
}
/**
 * "Sing/play this note and hold it": achieved once the pitch has been stable and within
 * tolerance of the target continuously for holdSec. A single non-matching or abstaining frame
 * resets the hold (no hidden grace period; wrap the input yourself if you want one).
 */
export declare class TargetHoldTracker {
    private readonly stableDet;
    private holdStart;
    private lastMatch;
    private done;
    private readonly target;
    private readonly opts;
    constructor(target: PitchTarget, opts?: HoldOptions);
    push(frame: PitchFrame): HoldState;
    reset(): void;
}
/**
 * Starting points, not laws. Singing: wider tolerance, a spread limit that lets +-70 c vibrato pass
 * (the window median is the sung note), shorter-lived dropouts forgiven. Guitar: tighter, no grace.
 * Voice values are checked against synthetic vibrato only; on the 6 real sung notes >= 0.5 s we have (Vocadito) the voice profile accepted 3 (the others glide >100 c inside the note), see packages/realtime-bench. Not tuned on real singers yet: override freely.
 */
export declare const CHECK_PROFILES: {
    readonly voice: {
        readonly toleranceCents: 60;
        readonly maxSpreadCents: 80;
        readonly windowSec: 0.25;
        readonly minVoicedFraction: 0.7;
        readonly minConfidence: 0.6;
        readonly holdSec: 0.5;
        readonly graceSec: 0.08;
    };
    readonly guitar: {
        readonly toleranceCents: 40;
        readonly maxSpreadCents: 30;
        readonly windowSec: 0.15;
        readonly minVoicedFraction: 0.8;
        readonly minConfidence: 0.7;
        readonly holdSec: 0.3;
        readonly graceSec: 0;
    };
};
export interface SungIntervalInput {
    /** The note that was played/sung first, MIDI (integer in practice). */
    rootMidi: number;
    /** Signed semitones from the root to the target: +7 = a fifth up, -12 = an octave down, 0 = unison. */
    semitones: number;
    /** The sung pitch (fractional MIDI), e.g. a TargetHoldTracker's stable median. */
    sungMidiFloat: number | null;
}
export interface SungIntervalOptions {
    /** Default 50 (use CHECK_PROFILES.voice.toleranceCents for singers). */
    toleranceCents?: number;
    /**
     * 'exact': the right note in the right octave (verifies octave and direction).
     * 'direction': the right pitch class in any octave, but on the correct side of the root (sing "a fifth up" an octave higher than the target and it passes; sing the same note below the root and it fails as wrong-direction). Octave is only reported via octaveShift. This is how a singer outside the guitar's register is judged while "up" and "down" still mean something.
     * 'register-free': the right pitch class in ANY octave and either side of the root; neither direction nor octave is verified.
     * Default 'exact'.
     */
    octave?: 'exact' | 'direction' | 'register-free';
}
export interface SungIntervalCheck {
    verdict: PitchVerdict;
    /** Deviation from the target note (nearest octave of it for register-free), cents; null on abstain. */
    centsOff: number | null;
    /** Sung interval from the root, semitones (fractional); null on abstain. */
    sungSemitones: number | null;
    /** Octaves from the target (sung - target, rounded). 0 when in the right octave. */
    octaveShift: number | null;
    /** Whether the sung note moved from the root in the expected direction (null for unison targets and register-free mode). */
    directionOk: boolean | null;
    /** On a miss: 'wrong-direction' | 'wrong-octave' | 'off-pitch'. On abstain: 'no-pitch'. */
    reason: 'wrong-direction' | 'wrong-octave' | 'off-pitch' | 'no-pitch' | null;
}
/** Did the singer produce `root + semitones`, in the right direction and octave? Miss reasons are ordered: right note in the wrong octave, then wrong direction, then plain intonation. */
export declare function checkSungInterval(input: SungIntervalInput, opts?: SungIntervalOptions): SungIntervalCheck;
export {};
