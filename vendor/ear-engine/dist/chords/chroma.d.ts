export declare class DfChroma {
    private readonly fft;
    private readonly re;
    private readonly im;
    readonly fs: number;
    constructor(fs: number);
    /**
     * `x`: audio at `fs` (the verifier passes its ~11 kHz decimated window, up to 4096 samples). `tuneCents`: the instrument's offset from A=440 (the salience fit's estimate).
     * `pcCents`: optional extra offset per pitch class (12 entries, cents) on top of `tuneCents`, for a note measured off pitch (third.ts).
     */
    analyze(x: ArrayLike<number>, tuneCents?: number, pcCents?: ArrayLike<number>): Float64Array;
    /** The costly half of analyze(): the spectrum of `x`, kept until the next load, so one window can be read under several tunings. */
    load(x: ArrayLike<number>): void;
    /** The chroma of the loaded window; arguments as in analyze(). */
    read(tuneCents?: number, pcCents?: ArrayLike<number>): Float64Array;
}
/** Daily Fret's signed chord template for a chord given as pitch classes [root, third, fifth, ...]: 1.0 / 0.9 / 0.8 on the tones, -0.5 elsewhere. */
export declare function dfTemplate(pcs: readonly number[]): Float64Array;
/** Mean-centred cosine (Pearson) of a chroma against a template, as Daily Fret's matcher scores it. -1..1, 0 for a flat chroma. */
export declare function chromaCosine(chroma: ArrayLike<number>, template: ArrayLike<number>): number;
/** Target's cosine and its margin over the best of the 36 maj/min/7 chords that are not the target. */
export declare function cosineVsVocab(chroma: ArrayLike<number>, target: readonly number[]): {
    cos: number;
    margin: number;
};
