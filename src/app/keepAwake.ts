import { useEffect, useRef } from 'react';
import { onVisible } from '../audio/visible';

/* Keeps the screen on while someone plays: with both hands on the guitar nobody touches it, so the phone would lock mid-drill. */

/** Minutes without a touch, a key or another sign of playing before the phone may sleep again: a phone left on its stand mustn't run flat. */
const IDLE_MIN = 20;
/** Safari grants the first hold only right after a tap, which it counts from the click, not from the finger going down. */
const TOUCHES = ['pointerdown', 'click', 'keydown'] as const;

type Hold = { /** Somebody is still playing: the idle time starts over. */ alive: (minutes?: number) => void; release: () => void };

/**
 * Holds the screen on. The browser drops the hold whenever the page is hidden and refuses one while the battery is low,
 * so it is asked for again when the page comes back and at each touch.
 */
export function keepAwake(): Hold {
  // Browsers without it (Safari before 16.4) keep the phone's own sleep setting.
  if (!('wakeLock' in navigator)) return { alive: () => undefined, release: () => undefined };
  let lock: WakeLockSentinel | null = null;
  let asking = false;
  let resting = false;
  let over = false;
  let idle = IDLE_MIN;
  let timer: ReturnType<typeof setTimeout>;
  const drop = () => {
    void lock?.release();
    lock = null;
  };
  const ask = async () => {
    if (asking || (lock && !lock.released) || document.visibilityState !== 'visible') return;
    asking = true;
    // A refusal (low battery, a power saver) isn't a fault: the phone sleeps as it would anyway.
    lock = await navigator.wakeLock.request('screen').catch(() => null);
    asking = false;
    if (over || resting) drop();
  };
  const alive = (minutes = idle) => {
    idle = minutes;
    resting = false;
    clearTimeout(timer);
    timer = setTimeout(() => {
      resting = true;
      drop();
    }, idle * 60_000);
    void ask();
  };
  const touched = () => alive();
  const offVisible = onVisible(touched);
  for (const e of TOUCHES) window.addEventListener(e, touched, { capture: true, passive: true });
  alive();
  return {
    alive,
    release: () => {
      over = true;
      clearTimeout(timer);
      offVisible();
      for (const e of TOUCHES) window.removeEventListener(e, touched, { capture: true });
      drop();
    },
  };
}

/** Keeps the screen on while `on`. A change of `sign` (a note heard, the next task) shows somebody is still playing. */
export function useKeepAwake(on: boolean, sign?: unknown, minutes?: number) {
  const hold = useRef<Hold | null>(null);
  useEffect(() => {
    if (!on) return;
    const held = (hold.current = keepAwake());
    return () => {
      held.release();
      hold.current = null;
    };
  }, [on]);
  // After the effect above, so the first sign finds the hold. A sign renews it and never lets go of it.
  useEffect(() => hold.current?.alive(minutes), [on, sign, minutes]);
}
