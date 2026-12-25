/**
 * Chord recognition on pitch-class evidence, with a calibrated-by-measurement confidence and abstention.
 *
 * Pipeline: evidence frames (12-bin chroma + energy, from decoded notes or the Basic Pitch posteriorgram)
 *   -> template cosine scores for {maj, min, 7, sus2, sus4, 5(power)} x 12 roots (+ N.C. from low energy)
 *   -> softmax (temperature fitted on a dev split, see bench) = per-frame "posterior-like" scores
 *   -> sticky Viterbi smoothing -> segments. A segment whose mean posterior is below `abstainBelow`
 *      is emitted as an abstain (label null) instead of a guess.
 *
 * Honesty notes: the temperature/thresholds are fitted on GuitarSet's dev players; `confidence` is only as
 * calibrated as the bench's reliability table says. Templates for sus2/sus4/5 are untested on real data
 * (GuitarSet's instructed chords are maj/min/7/hdim7 only); they are exercised by synthetic tests.
 */
import type { PitchedNoteEvent } from '../events.js';
export type ChordQuality = 'maj' | 'min' | '7' | 'sus2' | 'sus4' | '5';
export declare const DEFAULT_QUALITIES: ChordQuality[];
export interface ChordEvidenceFrame {
    time: number;
    chroma: Float64Array;
    /** Index of the pitch class of the lowest strongly-sounding note, or -1. Optional bass evidence. */
    bass?: number;
}
export interface ChordOptions {
    qualities?: ChordQuality[];
    /** Softmax temperature on cosine scores. Smaller = more confident. */
    temperature?: number;
    /** Probability of staying in the same chord between frames (Viterbi). */
    stay?: number;
    /** Chroma sum below this is "no chord" (silence / no harmonic evidence). */
    noChordEnergy?: number;
    /** Segments with mean posterior below this are reported as abstain (label null). */
    abstainBelow?: number;
    /** Bonus added to the score of the chord whose root is the bass pitch class. */
    bassBonus?: number;
    /** Power compression of chroma before matching (1 = none). */
    compress?: number;
    /** Segments shorter than this are merged into the neighbour. */
    minSegmentSec?: number;
}
export declare const DEFAULT_CHORD_OPTIONS: Required<ChordOptions>;
export interface ChordLabel {
    root: number;
    quality: ChordQuality;
}
export declare const chordName: (c: ChordLabel) => string;
export interface ChordFrameResult {
    time: number;
    /** Best state after smoothing; null = N.C. */
    chord: ChordLabel | null;
    /** Unsmoothed posterior of the best state (0..1). */
    posterior: number;
    /** Posterior mass of N.C. */
    noChordPosterior: number;
}
/** A chord over a time span. label === null with abstain set means "no decision", not "no chord". */
export interface ChordEvent {
    kind: 'chord';
    start: number;
    end: number;
    /** e.g. "Am", "G7", "Dsus4", "E5", or "N.C." (no harmonic evidence). null when abstaining. */
    label: string | null;
    root: number | null;
    quality: ChordQuality | null;
    confidence: number;
    confidenceKind: 'chord-posterior';
    abstain: 'low-confidence' | null;
    /** Runner-up hypotheses, best first (label, posterior). Lets a UI/drill accept alternates. */
    alternatives: Array<{
        label: string;
        posterior: number;
    }>;
    source: string;
}
interface State {
    name: string;
    root: number;
    quality: ChordQuality | null;
}
/** Per-frame posteriors over [states..., N.C.] (last entry). */
export declare function chordPosteriors(f: ChordEvidenceFrame, st: {
    states: State[];
    vecs: Float64Array[];
}, o: Required<ChordOptions>): Float64Array;
/** Smooth with a sticky Viterbi and return per-frame results and merged segments. */
export declare function recognizeChords(frames: ChordEvidenceFrame[], opts?: ChordOptions): {
    frames: ChordFrameResult[];
    events: ChordEvent[];
};
export interface ChromaOptions {
    stepSec?: number;
    windowSec?: number;
    minMidi?: number;
    maxMidi?: number;
}
/** Chroma from decoded notes: each note contributes (overlap seconds x confidence) to its pitch class. */
export declare function chromaFromNotes(notes: Array<Pick<PitchedNoteEvent, 'onset' | 'offset' | 'midi' | 'confidence'>>, durationSec: number, o?: ChromaOptions): ChordEvidenceFrame[];
/** Chroma window fitted on the GuitarSet dev players (1 s beat-ish context; 0.5 s was worse). */
export declare const GUITAR_CHROMA: ChromaOptions;
/** Convenience: notes (e.g. from `transcribe({profile:'guitar'})`) -> chord events with the dev-fitted defaults. */
export declare function chordsFromNotes(notes: Array<Pick<PitchedNoteEvent, 'onset' | 'offset' | 'midi' | 'confidence'>>, durationSec: number, opts?: ChordOptions, chroma?: ChromaOptions): ChordEvent[];
export {};
