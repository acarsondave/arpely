/* Whether a chord the engine named can have been played: people talking get named as chords too, and so does a ring lost in the room. */
import { isStrong } from './attack';
import type { Heard } from './heard';

/**
 * The least of the sound that has to sit in notes other than the loudest. A voice is one note and its breath, so little is left
 * over; a strum spreads over its strings. A phone can hear mostly one string of a real strum, so a strong attack counts without it.
 */
const OTHER_NOTES = 0.3;
/** How far a ringing chord has to stand above the room, dB. Below it the engine often reads what is left as the drill's other chord. */
const RING_DB = 6;

/** Always true without the engine's evidence, as in a scripted run. */
export function isPlayed(h: Heard): boolean {
  const { source, detail } = h;
  if (!detail || (source === 'strike' && isStrong(h))) return true;
  const { act, noiseShare, snrDb } = detail.ev;
  if (source === 'sustain' && snrDb <= RING_DB) return false;
  let all = 0;
  let loudest = 0;
  for (const a of act) {
    all += a;
    loudest = Math.max(loudest, a);
  }
  // Nothing sounding is 0 / 0, which is never enough.
  return (1 - noiseShare) * (1 - loudest / all) >= OTHER_NOTES;
}
