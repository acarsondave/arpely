/* How a thump on the guitar's body is told from a strum. */
import type { Heard } from './heard';

/**
 * How far the level from 250 Hz up has to jump in a strum. A thump lifts the lows and little else, and the chord still ringing
 * would be named for it. Of a beginner's 80 strums, each heard by a laptop and a phone, one of the 160 jumped less.
 */
const MIN_MID_RISE = 2;

/** Whether a strike left the middle nearly as it was. Not known when nothing came before it to measure against. */
export const isThump = (h: Heard) => h.midRise !== undefined && h.midRise < MIN_MID_RISE;
