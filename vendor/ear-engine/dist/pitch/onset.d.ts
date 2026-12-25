import type { UnpitchedOnsetEvent } from '../events.js';
export interface OnsetOptions {
    sampleRate: number;
    /** Block length for the level estimate, samples. Default 256. */
    block?: number;
    /** Rise over the recent level that counts as an onset. Default 3 (about +9.5 dB). */
    ratio?: number;
    /** Ignore blocks below this RMS. Default 0.01. */
    floorRms?: number;
    /** Minimum seconds between onsets. Default 0.08. */
    refractorySec?: number;
}
/**
 * Crude broadband energy-rise onset detector. Emits `UnpitchedOnsetEvent`s: it makes no claim
 * about pitch and cannot tell a re-attack from a swell inside a ringing note. `detectOnsetsFlux`
 * is the measured alternative for recordings, `StrumDetector` for live strums.
 */
export declare class EnergyOnsetDetector {
    private readonly block;
    private readonly ratio;
    private readonly floor;
    private readonly refractory;
    private readonly sr;
    private acc;
    private n;
    private blocks;
    private hist;
    private lastOnset;
    constructor(opts: OnsetOptions);
    push(samples: Float32Array): UnpitchedOnsetEvent[];
}
