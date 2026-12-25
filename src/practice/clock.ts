import { useEffect, useRef, useState } from 'react';

/**
 * Seconds played, measured from when the clock last started (plus what was banked before a pause), not
 * summed tick by tick: a throttled background tab or a late tick can't lose time.
 */
export function useStopwatch(running: boolean, cap: number) {
  const [ms, setMs] = useState(0);
  const banked = useRef(0);
  // Bumped by a reset so a clock that never stopped (Again on a played-out task) starts over from zero.
  const [epoch, setEpoch] = useState(0);
  const epochNow = useRef(0);
  useEffect(() => {
    if (!running) return;
    const start = performance.now();
    const before = banked.current;
    const mine = epochNow.current;
    const bank = () => {
      banked.current = Math.min(cap * 1000, before + performance.now() - start);
      setMs(banked.current);
    };
    const id = setInterval(bank, 250);
    return () => {
      clearInterval(id);
      // A pause keeps the time up to the press, not to the last tick (up to 250ms more); a reset has
      // already zeroed the bank, so its stale clock mustn't write it back.
      if (epochNow.current === mine) bank();
    };
  }, [running, cap, epoch]);
  const reset = () => {
    epochNow.current += 1;
    banked.current = 0;
    setMs(0);
    setEpoch((e) => e + 1);
  };
  return [Math.floor(ms / 1000), reset] as const;
}
