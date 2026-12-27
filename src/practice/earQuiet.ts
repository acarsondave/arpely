import { useEffect, useState } from 'react';
import { getPref, setPref } from '../store/prefs';

/** Whether ear training runs without the microphone on this device; null until read. */
export function useEarQuiet(): { on: boolean | null; set: (on: boolean) => void } {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    getPref('earQuiet').then(
      (v) => setOn(v === true),
      (err: unknown) => {
        console.warn('Whether ear training uses the mic could not be read; using it.', err);
        setOn(false);
      },
    );
  }, []);
  const set = (next: boolean) => {
    setOn(next);
    setPref('earQuiet', next).catch((err: unknown) => console.warn('The mic choice for ear training could not be kept for next time.', err));
  };
  return { on, set };
}
