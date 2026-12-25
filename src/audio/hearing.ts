import { useEffect, useState } from 'react';
import { levelOf } from './analysis';
import { audioInput, useInputState } from './browser';

/* "Hearing you" has to mean a sound was heard: a muted interface or the wrong input is live too, and silent. */

/** Quieter than this (-45 dBFS on levelOf's scale) is never the guitar. */
const LEAST = 0.25;
/** A sound stands this far (about 10 dB) above the room before it counts. */
const ABOVE_ROOM = 0.17;
/** Readings this alike (within 1 dB) for STEADY readings in a row are a fan or a hum, so they become the room. Strumming swings wider. */
const ALIKE = 0.015;
const STEADY = 12;
/** One reading's length: a single block is too short for a low rumble, whose level would jump about. */
const READ_SEC = 0.15;
/** The last sound counts this long, so the word holds between strums. */
const HOLD_MS = 3000;

/** Tells a sound from the room it is in. Fed only sound that arrived, so a paused input changes nothing. */
export class Hearing {
  private room: number | null = null;
  private read: number[] = [];
  private last: number[] = [];

  /** True when this block completes a reading that stands above the room. */
  push(block: Float32Array, sampleRate: number): boolean {
    for (const s of block) this.read.push(s);
    if (this.read.length < READ_SEC * sampleRate) return false;
    const level = levelOf(Float32Array.from(this.read));
    this.read = [];
    // Digital silence is a muted input, not a quiet room: the noise that follows it is no guitar.
    if (level === 0) return false;
    this.last = [...this.last.slice(1 - STEADY), level];
    const least = Math.min(...this.last);
    const steady = this.last.length === STEADY && Math.max(...this.last) - least < ALIKE;
    this.room = steady || this.room === null ? least : Math.min(least, this.room);
    return level >= Math.max(LEAST, this.room + ABOVE_ROOM);
  }
}

/** Has the live input picked up a sound above the room in the last few seconds? */
export function useHearing(): boolean {
  const state = useInputState();
  // Another input starts from its own room, so it has to be heard afresh.
  const device = state.status === 'live' ? state.device : null;
  const [heard, setHeard] = useState(false);
  useEffect(() => {
    if (device === null) return;
    const hearing = new Hearing();
    let quiet: ReturnType<typeof setTimeout> | undefined;
    const stop = audioInput.onBlock((block, sampleRate) => {
      if (!hearing.push(block, sampleRate)) return;
      setHeard(true);
      clearTimeout(quiet);
      quiet = setTimeout(() => setHeard(false), HOLD_MS);
    });
    return () => {
      stop();
      clearTimeout(quiet);
      setHeard(false);
    };
  }, [device]);
  return device !== null && heard;
}

/** Voice-call processing the browser kept on though it was asked not to: it flattens and gates a guitar. */
export function changesSound(settings: Record<string, unknown> | undefined): boolean {
  return !!settings && [settings.echoCancellation, settings.noiseSuppression, settings.autoGainControl].some((v) => v === true || (typeof v === 'string' && v !== ''));
}
