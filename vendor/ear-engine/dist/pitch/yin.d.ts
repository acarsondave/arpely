import type { PitchFrame } from '../events.js';
export interface YinOptions {
    sampleRate: number;
    /** Analysis window in samples (even). Lowest trackable pitch ~ sampleRate / (frameSize/2). Default 2048. */
    frameSize?: number;
    /** Samples between analyses. Default 512. */
    hop?: number;
    minHz?: number;
    maxHz?: number;
    /** YIN absolute threshold on the normalised difference (lower = stricter). Default 0.15. */
    threshold?: number;
    /** Below this RMS the frame is `silence`. Default 0.004 (~ -48 dBFS). */
    silenceRms?: number;
    /** Frames whose confidence (1 - dip) is below this abstain as `low-confidence`. Default 0.7. */
    minConfidence?: number;
    a4Hz?: number;
}
/**
 * Streaming YIN (de Cheveigné & Kawahara 2002) monophonic pitch tracker.
 *
 * - Pure TypeScript, no DOM/Node APIs, no allocation after construction in `push`: safe to run
 *   inside an AudioWorkletProcessor. Feed it whatever block size the host gives you.
 * - Direct O(W * tauMax) difference function (W = frameSize/2): ~1M multiply-adds per frame at the
 *   defaults. An FFT formulation (as Daily Fret's pitch.ts uses) is a future optimisation.
 * - It refuses rather than guesses: silence, aperiodic frames and weak dips come back with
 *   `abstain` set and hz = null. It tracks ONE pitch. Chords or two ringing strings are not
 *   detected as such; `confidence` measures periodicity, not correctness.
 */
export declare class YinPitchTracker {
    readonly sampleRate: number;
    readonly frameSize: number;
    readonly hop: number;
    /** Worst-case delay between a sound starting and the first frame that fully contains it, ms. */
    readonly algorithmicLatencyMs: number;
    private readonly W;
    private readonly tauMin;
    private readonly tauMax;
    private readonly threshold;
    private readonly silenceRms;
    private readonly minConfidence;
    private readonly a4;
    private readonly buf;
    private readonly d;
    private filled;
    private framesEmitted;
    private samplesConsumed;
    private readonly out;
    constructor(opts: YinOptions);
    /** Lowest pitch this configuration can resolve, Hz. */
    get lowestHz(): number;
    reset(): void;
    /**
     * Feed samples; `onFrame` is called once per completed hop. The frame object is REUSED between
     * calls: copy what you need (or use `pushCollect`).
     */
    push(samples: Float32Array, onFrame: (f: PitchFrame) => void): void;
    /** Convenience for tests/offline use: allocates. */
    pushCollect(samples: Float32Array): PitchFrame[];
    private abstain;
    private analyse;
}
