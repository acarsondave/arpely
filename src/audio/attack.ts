/* How a strum's attack is told from a swell or a bump in a chord already ringing. */
import type { Heard } from './chordHearer';
import { MIN_RISE } from './placement';

/**
 * The attack a strum needs before its ring may name it. Most bumps and single notes over a ringing chord rise less; a
 * hard thud can pass. An attack with no measured rise may be a chord already ringing when the listener opened.
 */
const STRONG_RISE = 5;

/** Whether the level jumped as a strum's does, not swelled as a ringing chord's can. */
export const attacked = (h: Heard) => h.source === 'strike' && (h.rise === undefined || h.rise >= MIN_RISE);

/** Whether the jump was measured, and big enough for the ring after it to name the strum. */
export const isStrong = (h: Heard) => (h.rise ?? 0) >= STRONG_RISE;
