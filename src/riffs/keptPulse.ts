import { useEffect, useRef, useState } from 'react';
import { useOnHeadphones } from '../audio/headphonePair';
import { getPref, setPref } from '../store/prefs';
import { startsClicking, withClick } from '../store/tempoPrefs';

/** What keeps time under a riff. */
export type Pulse = 'click' | 'drums' | 'off';
const NEXT: Record<Pulse, Pulse> = { click: 'drums', drums: 'off', off: 'click' };

/**
 * A riff's pulse and the key that steps through them: the click until another is picked in this riff, and then as it was
 * left. Drums are there only in headphones, because from a speaker they hide notes (drums.ts); without, a riff left on
 * drums plays its click, and has its drums back the next time they are on.
 */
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
  const worn = useOnHeadphones();
  const heard = pulse === 'drums' && !worn ? 'click' : pulse;
  const step = () => {
    pressed.current = true;
    const next = NEXT[heard] === 'drums' && !worn ? 'off' : NEXT[heard];
    setPulse(next);
    getPref('metronome')
      .then((kept) => setPref('metronome', { ...withClick(kept, key, next !== 'off'), [drums]: next === 'drums' }))
      .catch((err: unknown) => console.warn("The riff's click could not be kept.", err));
  };
  return [heard, step];
}
