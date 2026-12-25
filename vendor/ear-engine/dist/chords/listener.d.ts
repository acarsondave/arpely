import { type SalienceParams } from './salience.js';
export interface StrumEvidence {
    /** Strum onset, seconds from the first sample pushed. */
    onsetTime: number;
    /** When this evidence became available (end of the analysed window, or the next strum's onset). */
    time: number;
    /** Seconds of post-strum audio analysed. */
    windowSec: number;
    /** 0-based checkpoint index (0 = earliest). */
    checkpoint: number;
    act: Float64Array;
    /** Compressed magnitude spectrum the NNLS fit used and its window length in samples (input of the string-level veto, strings.ts). Absent on `weak` evidence. */
    spec?: Float32Array;
    specL?: number;
    /** Daily Fret-style 12-bin chroma of the same window (see chroma.ts). */
    chroma: Float64Array;
    /** Instrument tuning offset (cents from A=440) the NNLS fit settled on. Absent on `weak` evidence. */
    tuneCents?: number;
    /** The analysed window itself (decimated audio at `fs`), so a judge can measure a pitch more finely (verify.ts third tie-break). Absent on `weak` evidence. */
    seg?: Float32Array;
    /** As much audio again, ending just before the strike: what was already ringing. Absent on `sustain` evidence, when the window is too short to judge, and too soon after the start. */
    before?: Float32Array;
    /** Sample rate of `seg` and `before` (the listener's internal rate). */
    fs?: number;
    residual: number;
    noiseShare: number;
    /** Window RMS over the running noise floor, dB. */
    snrDb: number;
    /** Window was cut short by the next strum. */
    cut: boolean;
    /** Too short or too quiet to judge: judge() returns unclear. */
    weak: boolean;
    /** Not triggered by a detected strike: a chord is sounding but no onset was found (sustain fallback). `onsetTime` is then when the analysed window began. */
    sustain?: boolean;
    /** On `sustain` evidence: the first look after a detected strike, taken on time, so it usually holds only that strum's own ring. */
    afterStrike?: boolean;
    /** How far the level jumped at the strike (loudest just after over loudest just before): near 1 for a swell in a ringing chord. Absent on `sustain` evidence and with nothing before the strike. */
    rise?: number;
    /** The same from 250 Hz up only, where a strum jumps and a thump on the guitar's body hardly does. After dead silence it can be absent when `rise` is not. */
    midRise?: number;
}
export interface StrumListenerOptions {
    sampleRate: number;
    salience?: Partial<SalienceParams>;
    /** Checkpoints after the strum onset, seconds, rising. Default [0.12, 0.19, 0.28]. A list that ends sooner leaves more strums 'unclear'. */
    checkpoints?: number[];
    /** Seconds skipped after the onset (pick transient). Default 0.012. */
    skipSec?: number;
    /** Minimum analysable window, seconds. Default 0.07. */
    minWindowSec?: number;
    /** Flux peak threshold = floor + k * running mean. Defaults fitted by the bench. */
    fluxK?: number;
    fluxFloor?: number;
    /** Seconds subtracted from detected onsets (flux frame lag). */
    onsetShiftSec?: number;
    /** Refractory period between strums, seconds. */
    refractorySec?: number;
    /** A strike must raise frame RMS by this factor over ~80 ms earlier (default 1.0 = off). */
    minRise?: number;
    /** Minimum window RMS over noise floor (dB) to be judgeable. */
    minSnrDb?: number;
    /**
     * Sustain fallback: when a chord is sounding (frame RMS >= activeRatio x noise floor) and no strike has been detected
     * for this many seconds, analyse the last window anyway and emit evidence flagged `sustain`. 0 disables. Catches strikes the
     * flux detector missed (soft, or inside the refractory period) and a chord already ringing when listening starts.
     */
    sustainSec?: number;
    activeRatio?: number;
    /** Where the cut of drowning lows starts, dB: `lowCutDb` of an earlier listener on the same microphone. 0 to 24, default 0, and it follows the playing from there. */
    lowCutDb?: number;
}
export declare const DEFAULT_LISTENER: {
    checkpoints: number[];
    skipSec: number;
    minWindowSec: number;
    fluxK: number;
    fluxFloor: number;
    onsetShiftSec: number;
    refractorySec: number;
    minRise: number;
    minSnrDb: number;
    sustainSec: number;
    activeRatio: number;
    lowCutDb: number;
};
export declare class StrumListener {
    readonly fsInt: number;
    private readonly factor;
    private readonly fir;
    private readonly firBuf;
    private firPos;
    private phase;
    private readonly ring;
    private readonly ringMask;
    private n;
    private readonly sal;
    private readonly dfc;
    private readonly lowCut;
    private readonly rise;
    private readonly midRise;
    private readonly opts;
    private readonly fft;
    private readonly re;
    private readonly im;
    private readonly win;
    private readonly kLo;
    private readonly kHi;
    /** Levels of the last frame's bins, before compression. */
    private prevMag;
    private loudest;
    private readonly odfBuf;
    private readonly odfStartBuf;
    private odfCount;
    private nextFrameAt;
    private lastOnsetIdx;
    private lastTrigIdx;
    private lastStrikeIdx;
    private pending;
    private noise;
    /** Slow noise floor for the sustain fallback: drops at once, rises over ~25 s, so a steadily ringing chord stays 'active'. */
    private floorSlow;
    private rmsHist;
    constructor(o: StrumListenerOptions);
    get checkpointCount(): number;
    /** ODF frames currently retained (bounded) and frames seen in total. */
    get odfHistory(): {
        retained: number;
        seen: number;
    };
    /** Seconds of audio consumed so far. */
    get now(): number;
    /** Running estimate of the noise floor RMS. */
    get noiseFloor(): number;
    /** How far the lows are turned down now, dB. It takes seconds of playing to learn: hand it to the next listener on the same microphone. */
    get lowCutDb(): number;
    /**
     * The onset detector on the newest frame: its spectral flux and the threshold a strike there must beat (fluxFloor + fluxK x the
     * median flux of the ~1 s before). For diagnostics traces, where a missed strum shows as flux under its threshold. Worked out on
     * read, so the audio path pays nothing; the rise and refractory gates are not included.
     */
    get onsetStrength(): {
        flux: number;
        threshold: number;
    };
    private onsetTaken;
    /**
     * The strongest onset frame (flux over its threshold) since the last call, or flux 0 when no frame has finished since. A block can
     * span several frames, and onsetStrength, read once per block, misses a peak between two reads. Skips the start-up
     * frames the detector never calls an onset, and frames whose median window has left the buffer (seconds without a call).
     */
    takeOnsetPeak(): {
        flux: number;
        threshold: number;
    };
    private onsetAt;
    private readonly at;
    push(x: ArrayLike<number>): StrumEvidence[];
    /** Emit evidence for strums whose windows are still open (end of input). */
    flush(): StrumEvidence[];
    private onFrame;
    /** Chord sounding with no strike detected for sustainSec: judge the most recent window. */
    private maybeSustain;
    /** A real strike adds energy; spectral churn inside a ringing chord does not. Compares this frame's RMS with the quietest of the frames just before it. */
    private energyRise;
    private service;
    private evidence;
}
