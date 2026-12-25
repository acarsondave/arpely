import { useEffect, useRef } from 'react';
import { audioInput, inputScript } from './browser';
import { StruckChords } from './chordAnswer';
import { ChordHearer } from './chordHearer';

/** A fixture's scripted strums arrive this far apart, as the engine would settle them. */
const SCRIPT_STEP_MS = 120;

/**
 * Calls `onChord` with each chord strummed while `listening`, named from `names` (open shapes, `capo`
 * applied). A strum the engine accepts as none of them, or a ring with no strong attack, is not reported. The ear
 * quiz's played answers.
 */
export function useHeardChord(listening: boolean, names: readonly string[], capo: number, onChord: (name: string) => void) {
  const latest = useRef(onChord);
  useEffect(() => {
    latest.current = onChord;
  });
  const key = names.join(' ');
  useEffect(() => {
    if (!listening || !key) return;
    const script = inputScript?.strums;
    if (script) {
      const every = inputScript?.strumEvery ?? SCRIPT_STEP_MS;
      const ids = script.map((c, i) => setTimeout(() => c && latest.current(c), (i + 1) * every));
      return () => ids.forEach(clearTimeout);
    }
    const hearer = new ChordHearer(key.split(' '), capo);
    const struck = new StruckChords();
    const stop = audioInput.onBlock((block, rate) => {
      for (const chord of hearer.hear(block, rate).flatMap((x) => struck.take(x) ?? [])) latest.current(chord);
    });
    return () => {
      hearer.flush();
      stop();
    };
  }, [listening, key, capo]);
}
