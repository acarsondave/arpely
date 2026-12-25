/**
 * String-level wrong-note / extra-string analysis for a KNOWN voicing (browser-safe, no Node imports).
 *
 * The accept model (verify.ts) looks at the whole strum. It cannot tell "G with the B string fretted one semitone off"
 * from G: every chord tone is still there, one partial series is just 6% off. This stage asks the string-level question
 * on the same spectrum the NNLS fit used (`StrumEvidence.spec`):
 *
 *   1. The model is one harmonic-comb atom (h1..h10, flat-topped by the tuning tolerance) per voiced pitch + two noise atoms,
 *      amplitudes >= 0, so a string that is simply not sounding costs nothing (a treble-only strum is fine).
 *      A global tuning offset is estimated first: the offset in a +-40 cent grid that leaves it with the least residual.
 *   2. For each voiced string k the competing hypotheses are fitted by the same non-negative least squares:
 *        - k omitted                    -> how much the string's own comb explains ("own")
 *        - k moved to p+1 and to p-1     -> how much better the one-fret-off note explains the spectrum ("swap")
 *      Harmonic overlap is handled by the least squares itself: a neighbour semitone whose partials coincide with another
 *      voiced string's partials cannot explain anything those strings already explain. `uniq` reports how much of the
 *      neighbour's comb is NOT shared with the other voiced atoms, and the swap gain is discounted by it in the features.
 *   3. For each string the shape does not use but that could be strummed open (open pitches below the lowest voiced note,
 *      capo-aware) an "extra" atom is added to the model; its gain and its energy in the residual spectrum are the evidence.
 *      Works through harmonics when a phone high-pass has killed the fundamental (the comb's h2..h6 carry the evidence).
 *   4. Per-string features -> two tiny logistic models (wrong-note, extra), fitted by packages/bench on corpus training
 *      seeds. Output: a score in [0,1] per string and the suspect list.
 *   5. moved(): the same swap question two and three semitones away (Cadd9 against C), with its own logistic models: one for notes up to
 *      the chord's top one, one for notes above it.
 *
 * Allocation: everything here runs once per checkpoint of a strum that is about to be accepted (never per audio frame);
 * atoms are cached per (window length, tuning step, pitch).
 */
import { type SalienceParams } from './salience.js';
import { type ChordTarget } from './voicings.js';
export type SuspectKind = 'wrong-note' | 'extra' | 'missing';
export interface SuspectString {
    /** 0 = low E ... 5 = high E when the target knows its shape (ChordTarget.strings), else -1. */
    string: number;
    /** The pitch the target expects on this string (for 'extra': the open pitch of the string that should be silent). */
    midi: number;
    kind: SuspectKind;
    /** 'wrong-note' only: the pitch one to three semitones away that fits the spectrum better than `midi`. A caller can tell a note still ringing from the previous chord from a real wrong fret. On an 'extra': the note measured on that string, when it isn't the open one. */
    altMidi?: number;
    /** P(this string is wrong) from the fitted per-string model, 0..1. */
    confidence: number;
}
export declare const STRING_FEATURE_NAMES: readonly ["bias", "own", "swap", "swapLoss", "nbr", "nbrRel", "uniq", "ownRel", "tuneAbs", "ownU", "nbrU", "fracU", "gainU", "nU", "dU", "low", "mid", "dUlow", "dUmid", "fracLow", "fracNU", "noU", "gainLow", "swapLow", "pitch"];
export declare const EXTRA_FEATURE_NAMES: readonly ["bias", "gain", "amp", "gainU", "ampU", "residU", "nU", "wU", "low", "tuneAbs"];
export interface StringModel {
    wrong: number[];
    extra: number[]; /** moved(); a model without it never flags a moved note. */
    moved?: number[]; /** moved() for a note above the chord's top one; without it those notes are not tried. */
    movedUp?: number[];
}
export interface StringScore {
    string: number;
    midi: number;
    /** P(wrong note on this string) */ wrong: number;
    /** side the better-fitting alternative lies on: +1 = p+1, -1 = p-1, 0 none */ side: number;
    f: number[];
}
export interface ExtraScore {
    string: number;
    midi: number;
    extra: number;
    f: number[];
}
export interface StringAnalysis {
    tuningCents: number;
    strings: StringScore[];
    extras: ExtraScore[];
    /** max over wrong-note scores and extra scores */
    score: number;
    suspects: SuspectString[];
}
export interface MovedScore {
    string: number;
    midi: number;
    alt: number; /** P(the string holds `alt`, not `midi`), 0 without a fitted model. */
    moved: number;
    f: number[];
}
export declare const TUNE_GRID_CENTS: number[];
/** Open-string MIDI of the strings below the target's lowest voiced note and (when known) their string index. */
export declare function extraCandidates(t: ChordTarget): Array<{
    midi: number;
    string: number;
}>;
export declare class StringVeto {
    readonly fs: number;
    readonly params: SalienceParams;
    private readonly kLo;
    private readonly kHi;
    private readonly atoms;
    private noise;
    private noiseNb;
    models: StringModel;
    constructor(fs: number, models: StringModel, params?: Partial<SalienceParams>);
    private atom;
    private noiseAtoms;
    private static dot;
    /** dot() remembered between atoms that are themselves kept: the fits below pair the same few dozen again and again. */
    private static overlap;
    /** Fit amplitudes; returns residual energy (|b|^2 - 2 x.c + x'Gx) and fills x. */
    private fit;
    /** Atom of note `midi` restricted to partials that no voiced partial in `others` (Hz list) lies within a lobe width of. */
    private uniqueAtom;
    private lastTuning;
    /** The tuning step that leaves the target's own notes the least residual. moved() asks right after analyze() on the same window, so the last answer is kept. */
    private tuning;
    /**
     * Analyse one strum window against a voiced target. `spec`/`winLen` are StrumEvidence.spec / .specL.
     * Returns null when the target has no voicing or the window carries no energy.
     */
    analyze(spec: Float32Array, winLen: number, target: ChordTarget): StringAnalysis | null;
    /**
     * A string holding a note two or three semitones from the one asked for (C with the B string on D is Cadd9, Am with the G string open is Am7).
     * The swap test in analyze() only looks one fret either way. Notes of the chord itself are not tried: those are doublings, not another chord.
     * Returns one entry per string and foreign note, with the features the moved-note model reads.
     */
    moved(spec: Float32Array, winLen: number, target: ChordTarget): MovedScore[];
}
