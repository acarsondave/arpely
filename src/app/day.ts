import { useEffect, useState } from 'react';
import { dateKey } from '../store/model';

/** Milliseconds from `now` to the next local midnight, counted by the calendar so 23 and 25 hour DST days come out right. */
export function msUntilNextLocalMidnight(now: Date): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
}

/**
 * The local day, for screens left open overnight: re-renders when it changes. A timer fires at
 * midnight; background tabs throttle timers, so returning to the tab checks again.
 */
export function useDayKey(): string {
  const [day, setDay] = useState(() => dateKey(new Date()));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      setDay(dateKey(new Date()));
      clearTimeout(timer);
      timer = setTimeout(check, msUntilNextLocalMidnight(new Date()));
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') check();
    };
    check();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', check);
    };
  }, []);
  return day;
}
