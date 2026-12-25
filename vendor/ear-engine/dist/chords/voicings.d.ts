/** Standard tuning, low E to high E. */
export declare const STANDARD_TUNING: readonly number[];
export type ShapeFrets = readonly number[];
/** MIDI pitches of the sounding strings of a shape. `capo` raises every open string. Throws on a malformed shape. */
export declare function voicingFromFrets(frets: ShapeFrets, capo?: number, tuning?: readonly number[]): number[];
/**
 * Open and common shapes. The first nine are the chords Daily Fret's drills use; the rest are the confusable
 * set the verifier is benchmarked against (7ths, sus, power chords).
 */
export declare const GUITAR_SHAPES: Readonly<Record<string, ShapeFrets>>;
/**
 * Accepted alternative grips of the drill chords (low E first, -1 = muted). A drill that shows one shape must not fail a player who
 * fingers the same chord another standard way. Rule: every sounding string is a tone of the chord, the bass is the root or the fifth
 * of the open-position shape's bass family, and the grip is one a teacher shows for that chord. Not included on purpose: an open
 * string that the displayed shape mutes and that merely rings (C with the low E, D with the open A): that is a fault to name, not a grip.
 *   G  : 320003 (full), 320033 (high-string D)
 *   C  : x32010, 332010 (C/G: low G is the fifth)
 *   D  : xx0232, 200232 (D/F#: low F# is the third, thumb over the neck)
 *   A  : x02220, 002220 (A/E: low open E is the fifth)
 *   Am : x02210, 002210 (Am/E: low open E is the fifth)
 * A grip never leaves out a string between two it sounds: nothing would check what that string plays, so 310003 would count as the
 * two-finger G. 3x0003 needs no entry if the decider has a `pool`, which forgives one silent string; the rock G 3x0033 (no third)
 * counts less often. Without a pool both rarely count. A silent string at the low edge is only checked by `lowNote`, which misses some: 102220 can still count as A.
 * E, Em, Dm, F have no second standard grip here. Chords not listed accept only the displayed shape.
 */
export declare const ALTERNATE_SHAPES: Readonly<Record<string, readonly ShapeFrets[]>>;
export interface ChordSpelling {
    root: number;
    quality: string;
    pcs: number[];
}
/** "Am", "F#7", "Bbsus4", "E5" -> root + pitch classes. Throws on an unknown symbol. */
export declare function spellChord(name: string): ChordSpelling;
export declare const pcName: (pc: number) => string;
/**
 * What the verifier is asked to confirm. Give `voicing` when the shape is known (exact string pitches: enables
 * per-string diagnosis and the bass check); give only `pcs` to accept any voicing/octave of the chord.
 */
export interface ChordTarget {
    name: string;
    /** Pitch classes of the chord (chord tones). */
    pcs: number[];
    root: number;
    /** Sounding string pitches (MIDI), low to high. Absent = any voicing. */
    voicing?: number[];
    /** String index (0 = low E ... 5 = high E) of each `voicing` entry, same order; set by targetFromName. Lets the verdict name the suspect string. */
    strings?: number[];
    /** Capo fret the voicing was built with, below zero for a guitar tuned down (strings the shape leaves silent sound STANDARD_TUNING + capo). */
    capo?: number;
    /** Pitch classes the player may legitimately omit (e.g. the fifth). */
    optionalPcs?: number[];
    /** Other grips of the same chord that also count (voicing + string map, same capo). The verifier accepts if any variant does. */
    alternatives?: Array<{
        voicing: number[];
        strings: number[];
    }>;
}
/** Target for a chord symbol; uses the built-in open shape for the voicing unless `opts.anyVoicing`. */
export declare function targetFromName(name: string, opts?: {
    capo?: number;
    anyVoicing?: boolean;
    frets?: ShapeFrets;
    alternates?: boolean;
}): ChordTarget;
