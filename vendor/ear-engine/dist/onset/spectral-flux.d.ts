export interface FluxOptions {
    /** Analysis hop, seconds. Default 0.005. */
    hopSec?: number;
    /** Window length, seconds (rounded up to a power of two in samples). Default 0.046. */
    windowSec?: number;
    fminHz?: number;
    fmaxHz?: number;
    bandsPerOctave?: number;
    /** log(1 + gamma * magnitude) compression. Default 100. */
    gamma?: number;
    /** Frames of look-back for the flux difference (SuperFlux mu). Default 1. */
    lag?: number;
    /** Max-filter width across bands applied to the reference frame. Default 3 (1 = plain flux). */
    maxFilterBands?: number;
    /** Peak threshold: local-mean(odf) + delta * scale, where scale = median of positive ODF values. Default 3. */
    delta?: number;
    /** Local-mean window before/after the candidate, seconds. */
    meanPreSec?: number;
    meanPostSec?: number;
    /** A peak must be the maximum within +- this many seconds. Default 0.05. */
    peakHalfSec?: number;
    /** Minimum spacing of reported onsets, seconds. Default 0.03. */
    minGapSec?: number;
    /** Seconds subtracted from detected times (frame-centre/attack lag compensation). Default -0.01: times come out 10 ms later.
     * Fitted on a dev set by the bench. */
    timeShiftSec?: number;
    /** Absolute ODF floor. Without it, the median-based scale collapses on a perfectly steady tone and numerical ripple
     * (1e-3) passes the relative test (found by the steady-tone unit test). Default 0.2 (log-compressed units). */
    minFlux?: number;
}
export interface FluxOnset {
    time: number;
    strength: number;
}
export interface FluxResult {
    onsets: FluxOnset[];
    hopSec: number;
    odf: Float32Array;
}
export declare function spectralFluxOdf(x: Float32Array, sr: number, o?: FluxOptions): {
    odf: Float32Array;
    hopSec: number;
};
export declare function detectOnsetsFlux(x: Float32Array, sr: number, o?: FluxOptions): FluxResult;
export declare function pickPeaks(odf: Float32Array, hopSec: number, p: Required<Pick<FluxOptions, 'delta' | 'meanPreSec' | 'meanPostSec' | 'peakHalfSec' | 'minGapSec' | 'timeShiftSec' | 'minFlux'>>): FluxOnset[];
