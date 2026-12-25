export interface NoteListenerOptions {
    sampleRate: number;
    /** Tuning reference, Hz. Default 440. */
    a4Hz?: number;
    /**
     * The tones of a sound the app plays itself while it listens, such as its metronome's click, Hz. In a room that echoes they last long enough
     * to be taken for a note. They must be over 1400 Hz, or this throws: a lower one can't be told from a string. Default none.
     */
    clickHz?: number[];
}
export interface HeardNote {
    /** The nearest note, MIDI. */
    midi: number;
    /** How far from it the string rang, cents (minus is flat). */
    cents: number;
    /** When it was played, seconds from the first sample fed: its attack, or for a note without one (a hammer-on, a slide, a bend) where its pitch arrived. */
    at: number;
}
/**
 * Hears single guitar notes in a live signal and reports each once, when it is played.
 *
 * - A struck note is named from the first pitch frames that agree after its attack, about 0.1 s after the pluck. The same
 *   note struck again counts again, even while the first still rings.
 * - A note without an attack (hammer-on, pull-off, slide, bend) is named once its pitch has held for 0.15 s. Vibrato is
 *   not a new note.
 * - A note already ringing when listening starts is not a note played, so it is not reported.
 * - A pitch between two semitones is not a note, unless the guitar as a whole turns out to be tuned about that far off.
 * - Talk and strummed chords do get reported as notes: docs/NOTE-LISTENER.md says how often.
 * - Feed blocks of any size; the result does not depend on it. Works from 8 to 192 kHz.
 */
export declare class NoteListener {
    private readonly sr;
    private readonly a4;
    private readonly clickHz;
    private readonly tracker;
    private readonly attacks;
    private readonly steady;
    /** The last `KEEP_SEC` of audio, as a ring. */
    private readonly audio;
    private readonly riseWindow;
    private readonly attackWindow;
    private readonly partialsWindow;
    private fed;
    /** The pitch of the last frames, fractional MIDI, null where there was none; and their levels, RMS. */
    private pitches;
    private levels;
    /** The attack still waiting for its note, how many sure pitch frames in a row it has now, and whether its pitch has been read for the tuning. */
    private struck;
    /** The last attack no note has claimed, and any just before it. */
    private unclaimed;
    private ringing;
    /** How far from the nearest semitone the last struck pitches were, cents, and the guitar's tuning they give. */
    private offsets;
    private tuning;
    /** The pitch has not broken off or jumped since the last note. */
    private unbroken;
    /** The note the pitch is on, from when it got there. */
    private on;
    /** Nothing yet but what was ringing when listening started. */
    private opening;
    constructor(o: NoteListenerOptions);
    /** Forget everything heard; time starts again at 0. */
    reset(): void;
    /** Feed samples; `onNote` gets each note as soon as it is sure of it. */
    push(samples: Float32Array, onNote: (note: HeardNote) => void): void;
    private hear;
    /** Take in one more frame. */
    private follow;
    /** How far apart the pitches of a held note may be, cents: noise moves them by its share of the sound. */
    private legatoCents;
    private claim;
    /** The note the last attack started, once enough frames agree on it. */
    private hearStruck;
    /** Where `pitch` grew most: at the last attack or one close to it, or if it did not grow there at an earlier one. A click may come before the note is named. */
    private grewMost;
    private growth;
    /** Whether `pitch` is now only what the tones of the app's click share. */
    private isClick;
    /** `pitch` as a note, or null when it sits between two or is higher than a guitar goes. `tuning`: how far off the whole guitar is, cents. */
    private named;
    /**
     * A struck pitch as a note: by the guitar's own tuning when the plain reading fails. Not for a held pitch: bent or shaken on a guitar tuned
     * sharp, that would swing between two names.
     */
    private struckNote;
    /** Take one more struck pitch into the guitar's tuning, also one that sits between two notes: those say the most. */
    private readTuning;
    /**
     * How much a note's audible partials grew across `at`, dB (their median). `was` is its pitch before `at`: read at one
     * pitch, a string that is only being shaken would seem to grow as its partials move into place. When the app's click
     * sounds at `at`, what it can have added to a partial does not count as growth, and where that decides it the median is
     * the lower one. A string picked just before the click has an attack of its own without the click in it: nothing is taken off there.
     */
    private riseOf;
    /** Does the app's click sound just after an attack on `hz`, from sample `after`, and does it already in the short window from sample `around`? */
    private clicksAt;
    private nearClick;
    /** What the click's tones spill onto `hz`, in the window of the rise from sample `start`: read as far above the tones as `hz` is below them. */
    private spillAt;
    /** The notes really ringing when `pitch` is only the period they share, else null. */
    private realNotes;
    /** Whether `pitch` may be no more than the thump under a string plucked higher up: see `THUMP_TIMES`. */
    private inDoubt;
    /** The power of the first ten partials of `hz`, from index 1, in the audio from sample `start`. */
    private partialsOf;
    /** Power at `hz` in one window of the audio from sample `start` (Goertzel's algorithm); 0 before the first sample. */
    private power;
}
