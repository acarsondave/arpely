/** Pure music arithmetic. No DOM, no Node. */
export declare const A4_MIDI = 69;
export declare const A4_HZ = 440;
export declare const NOTE_NAMES: readonly ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export declare function midiToHz(midi: number, a4Hz?: number): number;
export declare function hzToMidi(hz: number, a4Hz?: number): number;
/** Signed distance from `targetHz` to `hz`, in cents. */
export declare function centsBetweenHz(hz: number, targetHz: number): number;
export declare function pitchClass(midi: number): number;
export declare function midiToName(midi: number): string;
/** Parse "A4", "C#3", "Bb2" (sharps/flats) to a MIDI number. */
export declare function nameToMidi(name: string): number;
/** Wrap a cents value into [-600, 600): the distance to the nearest pitch-class-equivalent pitch. */
export declare function wrapCentsToPitchClass(cents: number): number;
