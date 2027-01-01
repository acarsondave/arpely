import { useEffect, useRef, useState } from 'react';
import { getPref, setPref } from '../store/prefs';
import { startsClicking, withClick } from '../store/tempoPrefs';

/** What keeps time under a riff. */
export type Pulse = 'click' | 'drums' | 'off';
const NEXT: Record<Pulse, Pulse> = { click: 'drums', drums: 'off', off: 'click' };

/** A riff's pulse and the key that steps through them: the click until another is picked in this riff, and then as it was left. */
export function useKeptPulse(riff: string): [pulse: Pulse, step: () => void] {
  const key = `riff:${riff}`;
  // Beside the click's own switch and not in it: older versions of the app read that record as on or off.
  const drums = `drums:${key}`;
  const [pulse, setPulse] = useState<Pulse>('click');
  /** Pressed before the saved switch was read, which then has nothing to add. */
  const pressed = useRef(false);
  useEffect(() => {
    let live = true;
    getPref('metronome').then(
      (kept) => live && !pressed.current && setPulse(!startsClicking(kept, key) ? 'off' : kept?.[drums] ? 'drums' : 'click'),
      (err: unknown) => console.warn("The riff's click could not be read; it starts on.", err),
    );
    return () => void (live = false);
  }, [key, drums]);
  const step = () => {
    pressed.current = true;
    const next = NEXT[pulse];
    setPulse(next);
    getPref('metronome')
      .then((kept) => setPref('metronome', { ...withClick(kept, key, next !== 'off'), [drums]: next === 'drums' }))
      .catch((err: unknown) => console.warn("The riff's click could not be kept.", err));
  };
  return [pulse, step];
}
