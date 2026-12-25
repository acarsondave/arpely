import type { PitchFrame } from '../events.js';
export type PitchAlgorithm = 'yin' | 'mpm';
export interface PitchTrackerOptions {
    sampleRate: number;
    /** 'yin' (de Cheveigne & Kawahara 2002) or 'mpm' (McLeod & Wyvill 2005). Default 'mpm' (see README for the measurements behind the choice). */
    algorithm?: PitchAlgorithm;
    /**
     * How much audio one analysis looks at, seconds: at least this, rounded up to a power of two samples. The default
     * 0.0426 is 2048 samples at 44.1 and 48 kHz, and the same length in time on a 96 kHz interface or a 16 kHz headset
     * mic. A window in samples would be 21 ms at 96 kHz (too short for a low E) and 128 ms at 16 kHz (late).
     */
    windowSec?: number;
    /** The same in samples, for a caller that knows its rate; overrides `windowSec`. */
    frameSize?: number;
    /** Samples between analyses. Default a quarter of the window (512 at 44.1 and 48 kHz), or 512 when `frameSize` is given. */
    hop?: number;
    minHz?: number;
    maxHz?: number;
    /** YIN absolute threshold on the normalised difference (lower = stricter). Ignored by MPM. Default 0.15. */
    yinThreshold?: number;
    /** MPM key-maximum constant (fraction of the highest peak a peak must reach). Ignored by YIN. Default 0.9. */
    mpmK?: number;
    /** Below this RMS the frame is `silence`. Default 0.004 (~ -48 dBFS). */
    silenceRms?: number;
    /**
     * Let that level follow the room: 8 dB over the room's own noise (`roomRms`), from -64 dBFS up to `silenceRms`. For a
     * mic without automatic gain, where a guitar a metre away can sit under a fixed level in a silent room. Default false.
     */
    followRoom?: boolean;
    /** Frames whose confidence is below this abstain as `low-confidence`. Default 0.7. */
    minConfidence?: number;
    /** Promote to the lower octave when the period two times longer fits clearly better than the chosen one. Deliberately stateless: a continuity rule ("stay in the previous octave") was tried and rejected because every periodic signal is also periodic at 2x its period, so it would also suppress genuine octave leaps (sung P8). Default true. */
    octaveGuard?: boolean;
    a4Hz?: number;
}
/**
 * Streaming monophonic pitch tracker, FFT-based (O(N log N) per frame), for the browser main
 * thread or an AudioWorklet.
 *
 * - Pure TypeScript. No DOM/Node APIs. Nothing is allocated in `push` after construction.
 * - Feed any block size (128-sample worklet quanta included): frames are produced once per `hop`
 *   samples after the first `frameSize` samples, and the result does not depend on chunking.
 * - It refuses rather than guesses: silence, aperiodic frames and weak periodicity come back with
 *   `abstain` set and hz = null. It tracks ONE pitch; chords/two strings ringing together are
 *   not detected as such (confidence = periodicity, not correctness).
 * - The window is split as W + tauMax = frameSize: the difference/NSDF is computed over a fixed
 *   window W of samples against lags up to tauMax (the "true YIN" formulation), so the lowest
 *   trackable pitch needs W to hold at least a period or two (checked in the constructor).
 */
export declare class PitchTracker {
    readonly sampleRate: number;
    readonly algorithm: PitchAlgorithm;
    readonly frameSize: number;
    readonly hop: number;
    readonly minHz: number;
    readonly maxHz: number;
    /** Duration of audio one analysis looks at, ms. A note's pitch is only fully "in" the window this long after it starts. */
    readonly windowMs: number;
    /** Spacing between frames, ms. */
    readonly hopMs: number;
    private readonly W;
    private readonly tauMin;
    private readonly tauMax;
    private readonly yinThreshold;
    private readonly mpmK;
    private readonly silenceRms;
    private readonly followRoom;
    private readonly roomUp;
    private readonly minConfidence;
    private readonly octaveGuard;
    private readonly a4;
    private readonly buf;
    private readonly x;
    private readonly prefix;
    private readonly score;
    private readonly fft;
    private readonly M;
    private readonly re;
    private readonly im;
    private readonly pr;
    private readonly pi;
    private readonly peaks;
    private filled;
    private samplesConsumed;
    private room;
    private readonly out;
    constructor(opts: PitchTrackerOptions);
    /** Lowest pitch this configuration can resolve, Hz. */
    get lowestHz(): number;
    /** With `followRoom`: how loud the room's own noise is, RMS. 0 before the first frame. */
    get roomRms(): number;
    reset(): void;
    /** Feed samples; `onFrame` is called once per completed hop. The frame object is REUSED between calls: copy what you need (or use `pushCollect`). */
    push(samples: Float32Array, onFrame: (f: PitchFrame) => void): void;
    /** Convenience for tests/offline use: allocates. */
    pushCollect(samples: Float32Array): PitchFrame[];
    private fail;
    /** The level under which a frame is silence. */
    private silenceLevel;
    /**
     * Take in the room's noise from the last frame: the part of it that does not repeat, at its quietest lately. The
     * confidence is the share of the power that does, so a string that is ringing is not taken for the room.
     */
    private hearRoom;
    private analyse;
    /** Strongest local score maximum within +-4% of `tau` (at least +-2 samples), or -1. */
    private localBest;
    private pickYin;
    private pickMpm;
}
/**
 * Tracker settings by use, for any sample rate. Measured in packages/realtime-bench (results/realtime.json):
 * - guitar: 2048/512 samples at 44.1 and 48 kHz, reaches the low E (82 Hz); 46 ms window, a new frame every 11.6 ms.
 * - voice: 1024/256 at those rates, lowest 90 Hz; 23 ms window follows vibrato better (median error on +-50 c
 *   vibrato about half that of the 46 ms window). Basses singing below F#2 need `minHz: 60` and the guitar's window.
 */
export declare const TRACKER_PRESETS: {
    readonly guitar: {
        readonly algorithm: "mpm";
        readonly windowSec: 0.0426;
        readonly minHz: 60;
        readonly maxHz: 1400;
    };
    readonly voice: {
        readonly algorithm: "mpm";
        readonly windowSec: number;
        readonly minHz: 90;
        readonly maxHz: 1100;
    };
};
