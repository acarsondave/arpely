export declare const SAL_MIDI_MIN = 36;
export declare const SAL_MIDI_MAX = 88;
export declare const SAL_NOTES: number;
export interface SalienceParams {
    /** Partial amplitude falls as h^-alpha. */
    alpha: number;
    /** Extra weight on the fundamental (guitar mics under-represent it on low strings). */
    beta: number;
    /** Magnitude compression exponent applied to the spectrum (and to the atoms). */
    power: number;
    /** L1 penalty on note coefficients, as a fraction of the largest correlation. */
    lambda: number;
    /** Partials per note. */
    partials: number;
    bandLoHz: number;
    bandHiHz: number;
    nfft: number;
    /** Global tuning offset of the instrument, cents (A4 = 440 * 2^(cents/1200)). */
    tuningCents: number;
    /** Relative frequency tolerance of a partial (detune, string stiffness): atoms get a flat top this wide. */
    tolRel: number;
    /** Ring-over subtraction: fraction of the magnitude spectrum of the audio just before the strike removed from the post-strike spectrum (0 = off). */
    ringGamma: number;
    /**
     * Automatic tuning search: besides `tuningCents` the fit tries instrument offsets in steps of `tuneStepCents` up to +-tuneSearchCents
     * (hill-climbing outward from 0) and keeps the one that leaves the least unexplained energy, if it beats the nominal tuning by
     * `tuneMinGain` (relative residual drop; keeps in-tune audio on the nominal dictionary). 0 = off.
     */
    tuneSearchCents: number;
    tuneStepCents: number;
    tuneMinGain: number;
}
export declare const DEFAULT_SALIENCE: SalienceParams;
export interface SalienceResult {
    /** Activation per semitone, index 0 = MIDI 36. Units: compressed-magnitude amplitude of the note's strongest partial. */
    act: Float64Array;
    /** Energy fraction left unexplained after the fit (0 = perfect). */
    residual: number;
    /** Share of the fitted energy assigned to the noise atoms (0..1). */
    noiseShare: number;
    /** The compressed magnitude spectrum that was fitted (bins kLo..kHi of an nfft FFT), for the string-level veto (strings.ts). */
    spec: Float32Array;
    /** Window length (samples) the spectrum came from. */
    winLen: number;
    /** Instrument tuning offset (cents, relative to `tuningCents`) of the dictionary the fit used; 0 when in tune or the search is off. */
    tuneCents: number;
}
/** Harmonic-comb atom of a note with fundamental f0 for a window of L samples: sparse bins (relative to kLo) and values. Shared with the string veto (strings.ts). */
export declare function noteAtom(p: SalienceParams, fs: number, L: number, kLo: number, kHi: number, f0: number, keep?: (h: number, f: number) => boolean): {
    bins: Int32Array;
    vals: Float64Array;
};
/** Solves for note activations from a windowed audio segment at one sample rate. Reuses buffers; not re-entrant. */
export declare class NoteSalience {
    readonly params: SalienceParams;
    readonly fs: number;
    private readonly fft;
    private readonly re;
    private readonly im;
    private readonly kLo;
    private readonly kHi;
    private readonly dicts;
    private readonly NA;
    private readonly b;
    private readonly c;
    private readonly pm;
    private readonly re2;
    private readonly im2;
    private readonly x;
    private readonly windows;
    constructor(fs: number, params?: Partial<SalienceParams>);
    private hann;
    private dict;
    /** Magnitude spectrum (same normalisation as the fit) of the pre-strike segment into `pm`. */
    private preSpectrum;
    /** Fit `seg` (any length up to nfft; Hann-windowed internally). */
    analyze(seg: ArrayLike<number>, pre?: ArrayLike<number> | null): SalienceResult;
    /** NNLS of the current spectrum `this.b` on one dictionary. */
    private solve;
}
