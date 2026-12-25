import type { StrumEvidence } from './listener.js';
import type { ChordTarget } from './voicings.js';
export interface ThirdTieBreakOptions {
    /** A third measured closer to pitch than this (cents) is left alone (default 12). */
    minCents?: number;
    /** The measured peak must reach this fraction of the window's strongest spectral peak (70 Hz..1.2 kHz) to count (default 0.03). */
    minPeak?: number;
    /** Shorter windows are left alone: their spectral peaks are too wide to place a note between two semitones (default 0.15 s). */
    minWindowSec?: number;
    /** Any-voicing targets: an octave of the third is examined when its activation plus the rival third's reaches this fraction of the strongest note (default 0.05). */
    minAct?: number;
    /** A third measured this far off or more is not re-labelled (default 48: a hair inside the 50-cent midpoint, so measurement error cannot hand the parallel chord, played sharp or flat, to the target). */
    maxCents?: number;
    /**
     * A third string is examined only when the measured window holds at least this many of its periods (default 60). Fewer cycles bias the
     * peak toward the middle of two semitones (a G string 45 cents sharp read 45-47 cents below G# on a 0.17 s window), so low thirds
     * (E/Em's G string, C's E on the D string) are left to the plain fit; D's F# and Dm's F on the high E string (~350-370 Hz) qualify from
     * the 0.17 s checkpoint on, and the B-string thirds (A, Am, G) from 0.25 s.
     */
    minCycles?: number;
}
export declare const DEFAULT_THIRD_TIE_BREAK: Required<ThirdTieBreakOptions>;
export interface DetunedNote {
    /** String index (0 = low E ... 5 = high E) when the target knows its shape, else -1. */
    string: number;
    /** The pitch the target expects on that string. */
    midi: number;
    /** Measured offset from that pitch (after the instrument's global tuning), cents. Negative = flat. */
    cents: number;
}
/**
 * The semitone step from the target's third to the parallel rival's (-1: major target, minor rival; +1: minor target, major rival), or 0
 * when `rival` is not the target's parallel chord (same root, same tones except the third, which moved by one semitone).
 */
export declare function parallelStep(target: Pick<ChordTarget, 'pcs' | 'root'>, rival: Pick<ChordTarget, 'pcs' | 'root'>): number;
export declare const hz: (m: number, tune: number) => number;
/** Magnitude spectrum of `seg` (Hann, zero-padded to 8192), in a shared buffer: it holds until two other windows have been read. */
export declare function spectrum(seg: Float32Array, fs: number): Float64Array;
/**
 * Strongest local spectral maximum between `loHz` and `hiHz`, refined by parabolic interpolation on the log magnitude.
 * Returns its frequency and magnitude, or null when the band holds no local maximum.
 */
export declare function peakIn(mag: Float64Array, fs: number, loHz: number, hiHz: number): {
    f: number;
    a: number;
} | null;
/**
 * Corrected evidence for `target` when its pool holds the parallel chord and a third string measures between the two thirds (null when
 * nothing applies: no parallel rival / no audio / short window / third within `minCents` of pitch or drifted away from the rival).
 * Nearest semitone decides: nearer the target's third -> `detuned` lists it and its activation moves off the rival's third; nearer the
 * rival's third (by more than 100 - maxCents) -> `rival` lists it (cents from the rival's third) and the activation moves to the rival's
 * third, so a parallel chord played out of tune toward the target reads as the parallel chord. Between the two bands nothing moves.
 */
export declare function thirdTieBreak(ev: StrumEvidence, target: ChordTarget, pool: readonly ChordTarget[], o?: ThirdTieBreakOptions): {
    ev: StrumEvidence;
    detuned: DetunedNote[];
    rival: DetunedNote[];
} | null;
