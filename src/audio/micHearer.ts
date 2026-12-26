/* Chord listeners on the app's microphone, each starting from what the last one learned about it. */
import type { GuitarPitch } from '../app/guitarPitch';
import { ChordHearer } from './chordHearer';
import { lowsOfMic } from './lows';

/**
 * A phone can hear the lows far louder than the rest, and the engine takes seconds of playing to learn by how much. The ear quiz
 * opens a listener for every question: starting over each time, it missed most Em strums on a phone.
 */
export const micHearer = (names: readonly string[], { up, refHz }: GuitarPitch) => new ChordHearer(names, up, lowsOfMic, refHz);
