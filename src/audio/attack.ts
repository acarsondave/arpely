/* How a strum's attack is told from a swell or a bump in a chord already ringing. */
import type { Heard } from './chordHearer';
import { MIN_RISE } from './placement';

/**
 * The attack a strum needs before its ring may name it. Most bumps and single notes over a ringing chord rise less; a
 * hard thud can pass. An attack with no measured rise may be a chord already ringing when the listener opened.
 */
const STRONG_RISE = 5;

/**
 * How far the middle has to jump. A thump on the guitar's body lifts the lows and little else, and the chord still ringing
 * would be named for it. Of 160 strums by a beginner, recorded by a laptop and a phone, one jumped less.
 */
const MIN_MID_RISE = 2;

/** Whether the level jumped as a strum's does, not swelled as a ringing chord's can or only in the lows. */
export const attacked = (h: Heard) => h.source === 'strike' && (h.rise ?? MIN_RISE) >= MIN_RISE && (h.midRise ?? MIN_MID_RISE) >= MIN_MID_RISE;

/** Whether the jump was measured, and big enough for the ring after it to name the strum. */
export const isStrong = (h: Heard) => (h.rise ?? 0) >= STRONG_RISE;
