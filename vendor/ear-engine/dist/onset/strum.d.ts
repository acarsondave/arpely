export interface StrumDetectorOptions {
    sampleRate: number;
    /**
     * The tones of a sound the app plays itself while it listens, such as its metronome's click, Hz. What such a sound spills into the
     * strings' range is left out. They must be 2.5 kHz or more, or this throws: one of 2 kHz or lower can't be told from the strings. Default none.
     */
    clickHz?: number[];
}
/**
 * Streaming detector of strums, for timing them: the moments when many of the strings' partials get louder at once.
 *
 * - The scale follows the playing, so a quiet mic and a loud one give the same answer.
 * - A chord struck again while it still rings is found, where a detector of total level hears little change.
 * - It says when, not what: use `StrumListener` and the chord judges for the chord. Talking near the mic reads as strums.
 * - Any block size; the result does not depend on it. A strum is reported one spectrum (about 11 ms) after the top of its rise.
 */
export declare class StrumDetector {
    private readonly size;
    private readonly hop;
    private readonly sr;
    private readonly fft;
    private readonly win;
    private readonly re;
    private readonly im;
    private readonly buf;
    private readonly lo;
    private readonly hi;
    private readonly clickBins;
    /** First and last bin of the mirror image of the range above the click's tones. */
    private readonly above;
    private readonly fade;
    private readonly usualFrames;
    private readonly rippleFade;
    /** Levels of the last spectrum and of the one being taken, bins `lo - 1` to `hi + 1`. */
    private before;
    private now;
    private filled;
    private frames;
    private loudest;
    /** Rises of the latest frames, the newest last: with a click's spill left out, and with it. */
    private rises;
    private withClick;
    private ripple;
    private last;
    constructor(o: StrumDetectorOptions);
    reset(): void;
    /** Feed samples; `onStrum` gets the time of each strum, seconds from the first sample. */
    push(samples: Float32Array, onStrum: (at: number) => void): void;
    private analyse;
}
