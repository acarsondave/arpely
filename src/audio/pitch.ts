import { useEffect, useRef } from 'react';
import { CHECK_PROFILES } from 'ear-engine';
import { audioInput, inputScript } from './browser';

/** What the tuner hears in one frame: a pitch (fractional MIDI), silence (null), or several strings ringing. */
export type HeardPitch = { midiFloat: number | null; crowded: boolean; t: number };

const { minConfidence } = CHECK_PROFILES.guitar;

/**
 * Calls `onPitch` with every pitch frame while `listening`. A loud frame the engine can't give one
 * pitch to (a strum, two strings ringing) is `crowded`, so the tuner can ask for one string at a time
 * instead of guessing.
 */
export function usePitchFrames(listening: boolean, onPitch: (p: HeardPitch) => void) {
  const latest = useRef(onPitch);
  useEffect(() => {
    latest.current = onPitch;
  });
  useEffect(() => {
    if (!listening) return;
    if (inputScript?.pitch) {
      const frames = inputScript.pitch;
      if (inputScript.pitchPaced) {
        // Fixture mode, in real time: each reading arrives at its own time, so a probe can watch the screen settle.
        const ids = frames.map((p) => setTimeout(() => latest.current(p), p.t * 1000));
        return () => ids.forEach(clearTimeout);
      }
      // Fixture mode: the script's readings arrive at once, as if they had just been played.
      for (const p of frames) latest.current(p);
      return;
    }
    return audioInput.onString((frame) => {
      const voiced = frame.midiFloat !== null && frame.confidence >= minConfidence;
      // Only an aperiodic frame (a strum, strings beating) is "several strings". A low-confidence one is a
      // single note too weak to measure, mostly a ring dying away: the tuner holds through it.
      const crowded = !voiced && frame.abstain === 'aperiodic';
      latest.current({ midiFloat: voiced ? frame.midiFloat : null, crowded, t: frame.time });
    });
  }, [listening]);
}
