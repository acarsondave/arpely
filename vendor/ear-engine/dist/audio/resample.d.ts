/**
 * Band-limited resampler: windowed-sinc (Kaiser-ish via Blackman-Harris), 16 zero crossings,
 * anti-alias cutoff when downsampling. Good enough for analysis input; it is NOT bit-compatible
 * with librosa/soxr (which the Python Basic Pitch uses), so transcriptions of non-22.05 kHz files
 * can differ slightly from the Python reference. Fixtures are stored at 22.05 kHz to avoid this
 * in the parity tests.
 */
export declare function resample(x: Float32Array, fromRate: number, toRate: number): Float32Array;
