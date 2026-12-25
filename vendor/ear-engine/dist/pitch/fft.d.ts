/**
 * In-place radix-2 complex FFT with precomputed twiddles and bit-reversal table.
 * No allocation after construction. Size must be a power of two.
 */
export declare class FFT {
    readonly size: number;
    private readonly cos;
    private readonly sin;
    private readonly rev;
    constructor(size: number);
    /** Forward transform (e^{-i...}) of (re, im), in place. */
    transform(re: Float64Array, im: Float64Array): void;
}
export declare function nextPow2(n: number): number;
