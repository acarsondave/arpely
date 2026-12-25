import { useEffect, useState } from 'react';
import { coachVoice } from '../app/coachVoice';
import { useVoicesChecked } from '../app/coachVoices';

/** The coached intro's timing: the beats that travel before each task's count, and the wait for the voice choice. */
export const COUNT_STEP_MS = 700;
/**
 * How long the beats travel before the count while the coach says what's next. It stands in for the
 * spoken line's length; with the voice off there is nothing to wait for, so one beat.
 */
export const SAY_MS = 2400;
/**
 * The intro's talking time once the coach reports its lines skipped, `spent` ms into it: cut to the stand-in, but
 * never into the past (a late report starts the count from now). Null when there is nothing to shorten.
 */
export function skippedTalk(talk: number, spent: number): number | null {
  if (talk <= SAY_MS || spent >= talk) return null;
  return Math.max(SAY_MS, spent);
}

/** How long the intro waits for the stored voice choice before going ahead on the fallback. */
const VOICE_READ_CAP_MS = 1000;

/**
 * True once the stored voice choice and the saved voices are read, or after VOICE_READ_CAP_MS if storage is
 * slow to answer. The voice reads as on until then, so the intro waits rather than speaking a voice turned off,
 * and its first line is in the voice the session keeps.
 */
export function useVoiceSettled(): boolean {
  const read = coachVoice.useKnown();
  const checked = useVoicesChecked();
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setWaited(true), VOICE_READ_CAP_MS);
    return () => clearTimeout(t);
  }, []);
  return (read && checked) || waited;
}
