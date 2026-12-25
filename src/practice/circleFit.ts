import { BP, useDeskStep, useLowPhone, useMedia, useShortPhone } from '../ui/media';
import { useSidewaysPhone } from '../ui/orientation';

/**
 * How the note circle drill fits its screen. On a phone the question ("Before D") and a miss chip stay on one line
 * beside the count, so no question moves the answers. The circle gives up height on a short phone, and on a slim one
 * up to 720 high, where the answers take two rows; 164 and 148 are the least that keep about 1px between its notes.
 * On its side the phone gives this column half its width, so it takes the slim sizes and the two rows of answers.
 */
export function useCircleFit() {
  const slim = useMedia(`(width < ${BP.slim}px)`);
  const roomy = useMedia(`(width >= ${BP.roomy}px)`);
  const short = useShortPhone();
  const low = useLowPhone();
  const sideways = useSidewaysPhone();
  // Widths checked in Roboto and San Francisco, the two faces phones draw this in.
  const ask = slim || sideways ? { type: 'text-title1', read: 96 } : { type: roomy ? 'text-display-s' : 'text-large', read: 120 };
  const wheel = slim ? (short ? 148 : low ? 164 : 236) : short ? 176 : 236;
  return { wide: useDeskStep() >= 2, wheel, tight: (slim && low) || sideways, ...ask };
}
