import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { loadCount, sayCount } from '../audio/coachCount';
import { countInto } from '../audio/countedIn';
import { markCount } from '../audio/countLog';
import { COUNT_STEP_MS, SAY_MS, skippedTalk } from './intro';

/** The count is booked this long before its first beat: a busy page then can't make a word late. */
const BOOK_MS = 400;
/** How long the count waits for a drill's tempo that is slow to read, moving its beats on by HOLD_MS at a time. */
const STEP_WAIT_MS = 1000;
const HOLD_MS = 50;
/** The drill opens this long before the beat after the last word, so its first click is ready to land on it. */
const OPEN_MS = 350;

type IntroCount = {
  /** The intro is on screen, and which voice speaks (if any) is known. */
  on: boolean;
  /** Says the coach's lines and returns how long they take, 0 when it can't; null when there is nothing to say. */
  talk: ((skipped: () => void, late: (ms: number) => void) => number) | null;
  /** How far apart the beats are for the drill coming, in ms. */
  step: () => Promise<number>;
  /** Nothing stands between the count and the drill. Otherwise `onBlocked` is called in place of the count. */
  clear: boolean;
  onBlocked: () => void;
  onStart: () => void;
};

/**
 * The coached intro's clock: the beats travel while the coach speaks, then light on 3, 2, 1 with the words said on
 * them, and the drill's first click falls where a fourth would. Returns how many are lit, and the reset for the next intro.
 */
export function useIntroCount({ on, talk, step, clear, onBlocked, onStart }: IntroCount): [lit: number, reset: () => void] {
  const [count, setCount] = useState(0);
  // Bumped when the coach's lines didn't play when expected, so the count is timed again.
  const [retimed, setRetimed] = useState(0);
  const startedAt = useRef(0);
  const talkMs = useRef(SAY_MS);
  const stepMs = useRef(COUNT_STEP_MS);
  /** Until when the count may wait for the drill's tempo: Infinity before it has had to, 0 once the tempo is read. */
  const holdUntil = useRef(0);
  const booked = useRef(false);
  const spoken = useRef(false);

  // The talking time is fixed when the intro starts, with the travelling light: a voice toggle at any
  // point must not move the beats still due, or the count lands wherever the light happens to be.
  const begin = useEffectEvent(() => {
    const at = (startedAt.current = Date.now());
    // A late report (a slow network) never pulls beats into the past: the count starts from now at the latest.
    const skipped = () => {
      const ms = startedAt.current === at ? skippedTalk(talkMs.current, Date.now() - at) : null;
      if (ms === null) return;
      talkMs.current = ms;
      setRetimed((n) => n + 1);
    };
    // Lines that start late (the audio still waking on the first tap) move the count by as much.
    const late = (ms: number) => {
      if (startedAt.current !== at) return;
      talkMs.current += ms;
      setRetimed((n) => n + 1);
    };
    loadCount();
    booked.current = spoken.current = false;
    stepMs.current = COUNT_STEP_MS;
    holdUntil.current = Infinity;
    talkMs.current = talk ? talk(skipped, late) || SAY_MS : COUNT_STEP_MS;
    step().then(
      (ms) => {
        if (startedAt.current !== at) return;
        holdUntil.current = 0;
        // Once the words are booked, the beats keep the step they were booked at.
        if (!booked.current) stepMs.current = ms;
      },
      (err: unknown) => {
        if (startedAt.current === at) holdUntil.current = 0;
        console.warn("The count could not read the drill's tempo, so it keeps its own.", err);
      },
    );
  });
  /** Books the words for the first beat, or for now if that is past. True when the beat has moved instead: it is timed again. */
  const book = useEffectEvent((): boolean => {
    if (!clear || booked.current) return false;
    const now = Date.now();
    holdUntil.current = Math.min(holdUntil.current, now + STEP_WAIT_MS);
    if (now < holdUntil.current) {
      talkMs.current = Math.max(talkMs.current, now - startedAt.current + BOOK_MS) + HOLD_MS;
      setRetimed((n) => n + 1);
      return true;
    }
    booked.current = true;
    talkMs.current = Math.max(talkMs.current, now - startedAt.current);
    const inMs = startedAt.current + talkMs.current - now;
    const wait = sayCount(inMs, stepMs.current);
    spoken.current = wait !== null;
    markCount('count', `in ${Math.round(inMs + (wait ?? 0))} ms, a beat every ${Math.round(stepMs.current)}${wait === null ? ', silent' : ''}`);
    if (!wait) return false;
    talkMs.current += wait;
    setRetimed((n) => n + 1);
    return true;
  });
  const beat = useEffectEvent(() => {
    if (count === 0 && !clear) onBlocked();
    // A page that stalled can get here with the words not booked: they go first, or the lights would count alone.
    else if (count === 0 && book()) return;
    else if (count >= 3) {
      countInto(startedAt.current + talkMs.current + 3 * stepMs.current, spoken.current);
      onStart();
    } else setCount(count + 1);
  });

  // Each step is a timeout so no state is set while the effect runs.
  useEffect(() => {
    if (!on) {
      startedAt.current = 0;
      return;
    }
    if (startedAt.current === 0) begin();
    // Each beat is due at a set time from the intro's start, not from whenever the last beat rendered, so
    // a slow frame never stretches the count.
    const due = startedAt.current + talkMs.current + count * stepMs.current;
    const left = () => Math.max(0, due - Date.now());
    const booking = count === 0 ? setTimeout(() => book(), Math.max(0, left() - BOOK_MS)) : undefined;
    const early = count === 3 ? Math.min(OPEN_MS, (stepMs.current * 2) / 3) : 0;
    const id = setTimeout(beat, Math.max(0, left() - early));
    return () => {
      clearTimeout(id);
      clearTimeout(booking);
    };
  }, [on, count, retimed]);

  return [count, () => setCount(0)];
}
