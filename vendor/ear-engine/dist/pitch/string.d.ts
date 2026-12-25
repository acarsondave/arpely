import type { PitchFrame } from '../events.js';
export interface StringTrackerOptions {
    sampleRate: number;
    /** Lowest and highest open string it names. Defaults 52 and 720 Hz: a drop-tuned low string to a capo well up the neck. */
    minHz?: number;
    maxHz?: number;
    a4Hz?: number;
}
/**
 * The pitch of one plucked string for as long as it rings: a tuner's ear.
 *
 * `PitchTracker` asks every 46 ms window afresh what repeats in it. As a string dies its partials go one by one, and with
 * them that answer: a few cents while two of them trade places (a real string's partials are not in tune with each other),
 * a twelfth when only the third is left, which on a low E is a B. This one names the string at the pluck and then follows
 * its partials, each with its own offset learned while all of them rang, so losing one does not move the reading and what
 * is left can not rename the string. Only a new pluck does, or another string heard for a while.
 *
 * Same frames as `PitchTracker`. `aperiodic` means several strings at once, `low-confidence` a ring too faint to measure.
 */
export declare class StringTracker {
    readonly sampleRate: number;
    /** Spacing between frames, ms. */
    readonly hopMs: number;
    private readonly minHz;
    private readonly maxHz;
    private readonly a4;
    private readonly factor;
    private readonly fs;
    private readonly fir;
    private readonly line;
    private lineAt;
    private phase;
    private readonly size;
    private readonly hop;
    private readonly buf;
    private sinceHop;
    private samples;
    /** Points of the spectrum's transform, and the half-size one it is done with. */
    private readonly points;
    private readonly fft;
    private readonly cos;
    private readonly sin;
    private readonly hann;
    private hannLen;
    private readonly re;
    private readonly im;
    private readonly bins;
    private readonly db;
    private readonly noise;
    private readonly scratch;
    /** This frame's peaks, by frequency: Hz, dB, dB over the noise, and how much they say about what is being played. */
    private peaks;
    private readonly pHz;
    private readonly pDb;
    private readonly pSnr;
    private readonly pSay;
    /** The spectrum just before the last pluck: what already rang does not name the new string. */
    private readonly before;
    /** The last 0.15 s of spectra. A pluck is noticed a frame or two late, and its own attack must not count as what rang before it. */
    private readonly past;
    private readonly powers;
    private frames;
    /** Seconds since the last pluck; long ago when there has been none. */
    private since;
    /** Until when, on that clock, the followed string's levels are learned. */
    private learn;
    /** The power of the last pluck, fading slowly. */
    private struck;
    /** What `struck` was before the last pluck. */
    private wasStruck;
    /** The loudest partial of the plucks so far, dB, forgotten slowly. */
    private loudest;
    /** The loudest partial this pluck has had, dB. */
    private loud;
    /** The most power there was since the last pluck, four hops of it, and whether a good part of that has gone. */
    private crest;
    private faded;
    /** The string being followed: the pitch its state is measured from, 0 when there is none. */
    private ref;
    private quiet;
    private rival;
    private rivalHz;
    /** Partials the last string asked about had among the peaks. */
    private matched;
    private mess;
    /** Kalman state: [pitch, stretch per h^2, each partial's own offset], cents from `ref`, and its covariance. */
    private readonly n;
    private readonly s;
    private readonly P;
    private readonly gain;
    /** Where each partial's level may be at most, dB: it falls with the partial. -200 before it was heard. */
    private readonly level;
    /** How much each partial has jumped about lately, cents squared: a string's keeps still, the room's does not. */
    private readonly jitter;
    /** Where each partial has sat lately against its place, cents. */
    private readonly lean;
    /** What each partial's word is worth on where the string is. */
    private readonly vote;
    private readonly seen;
    private readonly at;
    private readonly err;
    private readonly dev;
    private readonly out;
    constructor(opts: StringTrackerOptions);
    reset(): void;
    /** Feed samples of any length; `onFrame` is called once a hop. The frame object is REUSED between calls. */
    push(samples: Float32Array, onFrame: (f: PitchFrame) => void): void;
    /** Convenience for tests/offline use: allocates. */
    pushCollect(samples: Float32Array): PitchFrame[];
    private say;
    private analyse;
    /** A pluck, `since` seconds ago, on top of what `before` holds. */
    private begin;
    /** What is known of a string just plucked: its pitch to 30 cents, its stretch, and each partial's own offset to 3. */
    private doubt;
    /** Nothing to follow this frame: after a while the string is forgotten, so the next sound is named afresh. */
    private lose;
    /** Level of every bin in dB (a Hann window over the last `len` samples), and the noise under it. */
    private spectrum;
    private findPeaks;
    /** How well one string at `hz` explains the peaks: what share of them is its, less what it should have and hasn't. */
    private explains;
    /** Name the string: at a pluck the one that explains the sound best, later only another string that stays. */
    private name;
    /** Has this peak come up in the last 0.15 s? Not when it only moved here: a turning peg takes its partials along. */
    private rose;
    /** How many partials of the string at `hz` have come up in the last 0.15 s. */
    private risen;
    /** Has another string, about as loud as a plucked one, come up over the one being followed? */
    private joined;
    /** Has the string at `hz` a partial that stands clear of the noise and near the level of the last pluck? */
    private strong;
    /** Has the string at `hz` a partial that is not also `other`'s, about as loud as a plucked string's? */
    private ownVoice;
    /** Do two pitches this far apart share a low partial (a/b, both up to 6)? */
    private related;
    private start;
    /** Fold this frame's partials into the string's pitch. Returns how sure it is, 0 when none was clear enough. */
    private follow;
}
