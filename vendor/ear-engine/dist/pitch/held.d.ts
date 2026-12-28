import type { PitchFrame } from '../events.js';
/** Who made a held note. 'unsure' is a real answer: a far, noisy microphone hides the difference. */
export type MadeBy = 'voice' | 'string' | 'unsure';
export interface HeldNote {
    /** Its middle pitch so far, fractional MIDI. */
    midi: number;
    /** When it began, seconds from the first sample fed. */
    start: number;
    /** How long it has been held, seconds. */
    sec: number;
    by: MadeBy;
    /** 0 is surely a plucked string, 1 surely a voice. */
    voice: number;
}
export interface HeldState {
    time: number;
    /** The pitch right now, fractional MIDI; null when there is none to tell. */
    midi: number | null;
    rms: number;
    /** The note being held, or null. The same object grows while the note lasts. */
    note: Readonly<HeldNote> | null;
}
export interface HeldNotesOptions {
    sampleRate: number;
    /** Tuning reference, Hz. Default 440. */
    a4Hz?: number;
}
/** The odds, as a logit, that these frames of one held note are a voice; null when they are too few. */
export declare function voiceLogit(frames: readonly Pick<PitchFrame, 'time' | 'midiFloat' | 'rms'>[]): number | null;
/**
 * Streaming: the note being held, sung or played, and which of the two it is. For exercises that ask for both, such as singing a note and
 * then finding it on the guitar.
 *
 * - One note at a time. A voice and a string sounding together read as whichever is louder, or as nothing.
 * - Slides, wobbles and vibrato are let through; a note counts once it has been steady for a quarter of a second.
 * - Any block size; the result does not depend on it.
 */
export declare class HeldNotes {
    /**
     * Set it while a string is what is waited for: a string struck on the very pitch just sung is then a note of its own, as long as the level
     * rises. Leave it off while listening for singing, where the same rule would cut one sung note in two at an accent.
     */
    expectString: boolean;
    private readonly tracker;
    private readonly steady;
    /** Pitched frames of the note, or of what may become one. */
    private frames;
    private levels;
    private note;
    private lastHeld;
    private logits;
    private reads;
    constructor(o: HeldNotesOptions);
    reset(): void;
    push(samples: Float32Array, onFrame: (state: HeldState) => void): void;
    private take;
}
