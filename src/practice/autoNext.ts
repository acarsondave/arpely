import { useEffect, useEffectEvent } from 'react';
import { coachLeft } from '../audio/coach';
import { useStopwatch } from './clock';

/** Seconds a coached session stays on a drill's result before it moves on by itself. */
export const AUTO_NEXT = 8;

/**
 * Seconds left of `total` while `on`, then `onOver`, once the coach has finished the line being said. Read off the clock:
 * counted one second at a time, a busy Mac made a minute's rest eight seconds longer. The second value starts it over.
 */
export function useCountdown(total: number, on: boolean, onOver: () => void) {
  const [spent, reset] = useStopwatch(on, total);
  const over = useEffectEvent(onOver);
  const done = spent >= total;
  useEffect(() => {
    if (!on || !done) return;
    let id: ReturnType<typeof setTimeout> | undefined;
    const go = () => {
      const said = coachLeft();
      if (said > 0) id = setTimeout(go, said);
      else over();
    };
    go();
    return () => clearTimeout(id);
  }, [on, done]);
  return [Math.max(1, total - spent), reset] as const;
}
