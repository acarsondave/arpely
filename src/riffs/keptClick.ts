import { useEffect, useRef, useState } from 'react';
import { getPref, setPref } from '../store/prefs';
import { startsClicking, withClick } from '../store/tempoPrefs';

/** Whether a riff's click is on, and its switch: on until it is turned off in this riff, and then as it was left. */
export function useKeptClick(riff: string): [on: boolean, toggle: () => void] {
  const key = `riff:${riff}`;
  const [on, setOn] = useState(true);
  /** Pressed before the saved switch was read, which then has nothing to add. */
  const pressed = useRef(false);
  useEffect(() => {
    let live = true;
    getPref('metronome').then(
      (kept) => live && !pressed.current && setOn(startsClicking(kept, key)),
      (err: unknown) => console.warn("The riff's click could not be read; it starts on.", err),
    );
    return () => void (live = false);
  }, [key]);
  const toggle = () => {
    pressed.current = true;
    setOn(!on);
    getPref('metronome')
      .then((kept) => setPref('metronome', withClick(kept, key, !on)))
      .catch((err: unknown) => console.warn("The riff's click could not be kept.", err));
  };
  return [on, toggle];
}
