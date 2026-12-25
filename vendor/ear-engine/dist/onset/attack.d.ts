export interface AttackDetectorOptions {
    sampleRate: number;
    /** An attack must raise the spectrum by this many dB a band, on average, within about 23 ms ... Default 2.2. */
    minRiseDb?: number;
    /** ... plus this many times what is usual lately (a ringing, buzzing or noisy signal moves by itself). Default 2. */
    overUsual?: number;
    /** Two attacks closer than this are one, seconds. Default 0.03. */
    refractorySec?: number;
}
/**
 * Streaming detector of plucks and other struck sounds: the mean rise, in dB, over log-spaced bands from `LAG` frames back.
 *
 * - Works in dB over each band's own noise floor, so a quiet mic and a loud one give the same answer.
 * - Each band is compared with its neighbours too, so vibrato and bends do not read as attacks.
 * - A note struck while others ring raises only its own bands; that is enough, where a detector of total energy hears nothing.
 * - Any block size; the result does not depend on it. Reports an attack one frame (5 to 8 ms) after its peak.
 */
export declare class AttackDetector {
    /** Samples between spectra. */
    readonly hop: number;
    private readonly sr;
    private readonly size;
    private readonly minRise;
    private readonly overUsual;
    private readonly refractory;
    private readonly fft;
    private readonly win;
    private readonly re;
    private readonly im;
    private readonly buf;
    /** First FFT bin of each band; the last entry closes the last band. */
    private readonly edges;
    private readonly usualFrames;
    private readonly floorUp;
    private readonly floor;
    /** Band levels of the last `LAG` frames and the one being filled, as a ring by frame number. */
    private readonly rows;
    private filled;
    private frames;
    private rises;
    private last;
    constructor(o: AttackDetectorOptions);
    reset(): void;
    /** Feed samples; `onAttack` gets the time of each attack, seconds from the first sample. */
    push(samples: Float32Array, onAttack: (at: number) => void): void;
    private analyse;
}
