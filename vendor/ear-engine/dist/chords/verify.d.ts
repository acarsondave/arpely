import { StrumListener, type StrumEvidence, type StrumListenerOptions } from './listener.js';
export { StrumListener, DEFAULT_LISTENER, type StrumEvidence, type StrumListenerOptions } from './listener.js';
import type { ChordTarget } from './voicings.js';
import { StringVeto, type SuspectString, type StringModel } from './strings.js';
import { type VerifyModels } from './verify-model.js';
import { type ThirdTieBreakOptions, type DetunedNote } from './third.js';
export { thirdTieBreak, parallelStep, DEFAULT_THIRD_TIE_BREAK, type ThirdTieBreakOptions, type DetunedNote } from './third.js';
export declare const FEATURE_NAMES: readonly ["bias", "cov", "foreign", "oct", "min", "mean", "absent", "bass", "lowBelow", "wrongThird", "noise", "res", "root", "third", "fifth", "seventh", "foreignMax", "foreign2", "nTones", "min2", "cosAct", "cosActMargin", "cosDf", "cosDfMargin", "contra", "nbr"];
export type FeatureVector = number[];
export type StringStatus = 'ok' | 'weak' | 'missing';
export interface StringReport {
    midi: number;
    status: StringStatus; /** presence relative to the chord's own strings, 1 = typical */
    presence: number;
}
export interface Judgement {
    /** P(right chord and every expected string sounding). */
    pAccept: number;
    /** P(right chord), allowing missing strings. */
    pIdentity: number;
    /** Per expected string (voicing mode only). */
    strings: StringReport[];
    features: FeatureVector;
    mode: 'voicing' | 'pc';
}
export declare const STRING_MISSING_BELOW = 0.1;
export declare const STRING_WEAK_BELOW = 0.45;
/** Features of a note-activation vector against a target. Exposed for the bench's model fitting. */
export declare function featuresFor(act: ArrayLike<number>, residual: number, noiseShare: number, target: ChordTarget, dfChroma?: ArrayLike<number>): {
    f: FeatureVector;
    strings: StringReport[];
    mode: 'voicing' | 'pc';
};
export interface VerifyOptions {
    models?: VerifyModels;
    /** Confidence needed to accept at each checkpoint (later checkpoints can be looser). */
    acceptAt?: number[];
    /** Below this identity probability the strum is rejected as a different chord. */
    rejectBelow?: number;
    /** Identity needed to call "partial" (right chord, strings missing). */
    partialAt?: number;
    /**
     * The other chords this drill can ask for (its pool). With a pool the decision is relative: the target must also
     * out-score every rival, so it can accept on weaker absolute evidence (a rival that fits better vetoes it). A bigger
     * chord whose added note is silent is no rival (`ownNoteSilent`), and neither is one that only a ringing string's overtone
     * suggests (`thirdIsOvertone`).
     */
    pool?: ChordTarget[];
    /** With a pool: minimum pIdentity to accept at each checkpoint (default 0.3). */
    poolAcceptAt?: number[];
    /** With a pool: target pIdentity must be at least this multiple of the best rival's (default 2). */
    poolRatio?: number;
    /** With a pool and a voiced target: a pool accept also needs pAccept at least this (default 0 = off; a known shape's strings must not contradict it). */
    poolMinAccept?: number;
    /** With a pool: a 'wrong-chord' reject on a dominant rival (rival > 0.5 and >= poolRatio x the target's identity) is only issued from this checkpoint on (default 2, or any that hears 0.28 s of the strum). A half-heard slow strum can show a rival at checkpoint 1 that the full strum rules out. */
    rejectFromCheckpoint?: number;
    /**
     * With a pool: "clear-margin" accept for quiet playing. When every rival is nearly ruled out (target pIdentity >= `poolClearRatio` x the
     * best rival's) a lower identity floor `poolClearMin` is enough, from the second checkpoint on, but only for a CLEAN spectrum: the voiced
     * target explains it (coverage >= `poolCleanCov`) and nothing foreign or contradicting is there (foreign <= `poolCleanForeign`, contra <=
     * `poolCleanContra`). A very quiet or nylon-soft string drags the absolute identity down while the rest of the spectrum stays clean; a
     * wrong shape that merely lacks a string (lifted finger, extra note) leaves foreign/contra energy. Voiced targets only. poolClearMin 0 = off.
     * See "Quiet and slow strums" in docs/DECISIONS.md.
     */
    poolClearMin?: number;
    poolClearRatio?: number;
    poolCleanCov?: number;
    poolCleanForeign?: number;
    poolCleanContra?: number;
    /**
     * Per-string presence gate for the clear-margin accept: a voiced string counts as absent when its presence (StringReport.presence) is under
     * `poolCleanFloor`, and the accept needs fewer than `poolCleanAbsent` (a fraction of the voiced strings) absent. A quiet string leaves one or two
     * strings low; a subset or power chord (C5 x35xxx for C) leaves most strings absent while the few notes it does play explain the sound.
     */
    poolCleanFloor?: number;
    poolCleanAbsent?: number;
    /**
     * Pitch-class check for the clear-margin accept: every distinct pitch class of the voiced chord (root, third, fifth...) needs at least one string
     * whose presence reaches this floor. Catches a shape whose third is missing even though the fret repeats another chord note (C5 x355xx for C).
     * 0 = off.
     */
    poolCleanPcFloor?: number;
    /**
     * String-level veto (strings.ts): before an accept is issued for a target with a known voicing, every string is checked for a wrong
     * note (one to three semitones off) and every silent low string for an unwanted extra ring. A flagged strum becomes 'partial' (reason 'wrong-string',
     * `suspectStrings` says which) instead of 'accept'. false = off. Default: on.
     */
    stringVeto?: false | {
        model?: StringModel;
        wrongAt?: number;
        extraAt?: number; /** A note two or three semitones from the one asked for (Cadd9 for C); above 1 = off. */
        movedAt?: number;
        deferWrongAt?: number;
        deferExtraAt?: number;
    };
    /**
     * Third tie-break (third.ts): with a voiced target whose pool holds its parallel major/minor, a third string measured out of tune toward
     * the rival's third but still nearer its own is judged as the target's third (and the string veto does not call that string a wrong
     * note); the verdict then carries `detuned`. One nearer the rival's third is judged as the rival's (the parallel chord, out of tune
     * toward the target, is not the target). false = off. Default: on.
     */
    thirdTieBreak?: false | ThirdTieBreakOptions;
}
export declare const DEFAULT_VERIFY: {
    acceptAt: number[];
    rejectBelow: number;
    partialAt: number;
    poolAcceptAt: number[];
    poolRatio: number;
    poolMinAccept: number;
    rejectFromCheckpoint: number;
    poolClearMin: number;
    poolClearRatio: number;
    poolCleanCov: number;
    poolCleanForeign: number;
    poolCleanContra: number;
    poolCleanFloor: number;
    poolCleanAbsent: number;
    poolCleanPcFloor: number;
    vetoWrongAt: number;
    vetoExtraAt: number;
    vetoMovedAt: number;
    deferFrac: number;
};
export declare function judge(ev: Pick<StrumEvidence, 'act' | 'residual' | 'noiseShare' | 'chroma'>, target: ChordTarget, models?: VerifyModels): Judgement;
export type Verdict = 'accept' | 'partial' | 'reject' | 'unclear';
export interface StrumVerdict {
    verdict: Verdict;
    /** Confidence in the verdict itself (accept: pAccept; reject: 1-pIdentity; partial: pIdentity; unclear: 0). */
    confidence: number;
    onsetTime: number;
    /** When the verdict became available. */
    time: number;
    /** Seconds from strum onset to the verdict. */
    latencySec: number;
    strings: StringReport[];
    missing: number[];
    checkpoint: number;
    reason: 'ok' | 'wrong-chord' | 'strings-missing' | 'wrong-string' | 'too-quiet' | 'too-short' | 'ambiguous';
    /** String-level suspects (strings.ts), most confident first; present on 'wrong-string' partials (and on accepts that carried a sub-threshold suspect is NOT reported). */
    suspectStrings?: SuspectString[];
    /** 'strings-missing' only: a string looks wrong or extra, or another chord of the pool fits about as well, so the strum may be another chord. */
    contested?: boolean;
    /** Accepts only: voiced third strings the third tie-break measured out of tune (a "tune this string" hint). */
    detuned?: DetunedNote[];
    /** Accepts only: strings the shape leaves silent that rang (the open A under D, or the low E), measured to be open. */
    ringing?: SuspectString[];
    /** 'strike': a detected strum; 'sustain': a chord sounding with no detected strike (see StrumListenerOptions.sustainSec). */
    source: 'strike' | 'sustain';
    /** Stream time (s) at which the player changed to / struck this chord: the detected strike time. null for 'sustain' verdicts (no strike was seen). */
    changeAt: number | null;
}
/**
 * Per-strum decision. A target with `alternatives` (other accepted grips) is judged once per grip: the strum is accepted as soon as any
 * grip accepts it. Otherwise the verdict waits until every grip has decided, then: an 'accept' one had held back, else any 'partial' (the most identity-confident one, so
 * the hint names the strings of the grip the player is closest to), else 'reject' only if every grip rejects, else 'unclear'.
 */
export declare class StrumDecider {
    readonly target: ChordTarget;
    private readonly variants;
    private result;
    constructor(target: ChordTarget, o?: VerifyOptions, veto?: StringVeto | null);
    get decided(): StrumVerdict | null;
    add(ev: StrumEvidence): StrumVerdict | null;
    finish(): StrumVerdict;
    private pick;
}
export type VerifyEvent = {
    type: 'strum';
    time: number;
} | ({
    type: 'verdict';
} & StrumVerdict & {
    target: string;
});
export interface ChordVerifierOptions extends StrumListenerOptions, VerifyOptions {
    target?: ChordTarget;
    /**
     * A 'sustain' accept is held this many stream seconds before it is emitted (default 0.2; 0 = immediately). The sustain check
     * runs on a timer and can land just before a strike the flux detector has not reported yet (strike events trail the strike by
     * ~0.12 s), in which case the window it judged is mostly the previous sound. A strike that arrives inside the hold cancels it.
     */
    sustainHoldSec?: number;
}
/** setTarget drops checks whose strike began more than this long before the switch (strikes are reported ~0.12 s late). */
export declare const RETARGET_GRACE_SEC = 0.15;
/** Streaming verifier for one target at a time (switch with setTarget when a drill moves on). */
export declare class ChordVerifier {
    readonly listener: StrumListener;
    private target;
    private deciders;
    private lastVerdictAt;
    private readonly vo;
    private readonly veto;
    private readonly sustainHoldSec;
    private pendingSustain;
    /** Evidence whose strike began before this stream time was aimed at an earlier target and is dropped. */
    private cancelBefore;
    constructor(o: ChordVerifierOptions);
    /**
     * Aim at a different chord. Checks already in flight were started for the old target, so they are cancelled: a strike that
     * began more than `graceSec` before this call is never judged (a strike inside the grace is reported late and belongs to the
     * new target). Without this a verdict for the old target could still arrive under its name after the switch.
     * Setting the target already in force changes nothing; the same name with another capo or grip is a different target.
     * The `pool` stays as it was given: after a change of capo, use a new verifier with a pool built for that capo.
     */
    setTarget(t: ChordTarget | null, graceSec?: number): void;
    private handle;
    private release;
    push(x: ArrayLike<number>): VerifyEvent[];
    flush(): VerifyEvent[];
}
