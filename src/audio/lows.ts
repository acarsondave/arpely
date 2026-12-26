import { audioInput } from './browser';

/** How far ear-engine has turned one microphone's lows down, dB. Whoever listens next starts from it, and keeps it up to date. */
export type Lows = { db: number };

const known = new Map<string, Lows>();

/** The microphone in use, kept while the app is open. */
export function lowsOfMic(): Lows {
  const mic = audioInput.micInfo()?.device;
  const lows = known.get(mic ?? '') ?? { db: 0 };
  // Not known yet: it could be any microphone, so nothing is kept.
  if (mic) known.set(mic, lows);
  return lows;
}
