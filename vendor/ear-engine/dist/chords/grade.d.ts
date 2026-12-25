import type { StrumVerdict } from './verify.js';
/**
 * How well a strum of the target was played.
 * clean: accepted, and nothing says a string was lost. partial: accepted, but the engine only just had it, two strings never sounded, or a string that should be silent rang.
 * close: not accepted because a string is silent, though every note of the chord sounds and no other chord fits. A strict app counts clean only, a forgiving one
 * may count close as well.
 */
export type StrumGrade = 'clean' | 'partial' | 'close';
/** An accept less sure than this is partial. */
export declare const CLEAN_CONFIDENCE = 0.5;
/** A string whose presence is under this did not sound at all. */
export declare const SILENT_PRESENCE = 0.01;
/** One silent string is within the string model's error on clean strums (doublings hide each other); two are not. */
export declare const SILENT_STRINGS = 2;
/** For 'close': each note of the chord needs one string at least this present, so a power chord never passes for a major or minor. */
export declare const NOTE_PRESENCE = 0.1;
/**
 * Grades one strum's verdict on its own target; null when it is not that chord (or can't be told). Set to rarely call a clean strum
 * partial (about 1 in 30) at the price of letting some muted strings through as clean: see docs/STRICTNESS-POLICY.md. A detuned string
 * is a tuning matter, not a playing one, so it leaves the grade alone.
 */
export declare function gradeStrum(v: Pick<StrumVerdict, 'verdict' | 'reason' | 'confidence' | 'strings' | 'contested' | 'ringing'>): StrumGrade | null;
