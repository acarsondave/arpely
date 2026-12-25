/* Chord listeners on the app's microphone, each starting from what the last one learned about it. */
import { audioInput } from './browser';
import { ChordHearer, type Lows } from './chordHearer';

const known = new Map<string, Lows>();

/** The microphone in use, kept while the app is open. */
function lowsOfMic(): Lows {
  const mic = audioInput.micInfo()?.device;
  const lows = known.get(mic ?? '') ?? { db: 0 };
  // One without a name could be any microphone, so nothing is kept for it.
  if (mic) known.set(mic, lows);
  return lows;
}

/**
 * A phone can hear the lows far louder than the rest, and the engine takes seconds of playing to learn by how much. The ear quiz
 * opens a listener for every question: starting over each time, it missed most Em strums on a phone.
 */
export const micHearer = (names: readonly string[], capo: number) => new ChordHearer(names, capo, lowsOfMic);
