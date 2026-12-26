import { CHECK_PROFILES, StableNoteDetector, type PitchFrame } from 'ear-engine';

export const VOICE = CHECK_PROFILES.voice;
const { windowSec, maxSpreadCents, minVoicedFraction, minConfidence } = VOICE;

/**
 * Turns ear-engine pitch frames into sung notes (fractional MIDI): each steady one reported once while it lasts.
 * `ringing` is the last one reported, until it stops.
 */
export class SungNoteListener {
  private readonly steady = new StableNoteDetector({ windowSec, maxSpreadCents, minVoicedFraction, minConfidence });
  ringing: number | null = null;

  push(frame: Readonly<PitchFrame>): number | null {
    const status = this.steady.push({ ...frame });
    if (!status.stable || status.medianMidiFloat === null) {
      if (status.reason !== 'unsteady') this.ringing = null;
      return null;
    }
    // A semitone away is a new note even without a break: a voice can come in while the app's note still sounds.
    if (this.ringing !== null && Math.abs(status.medianMidiFloat - this.ringing) < 1) return null;
    return (this.ringing = status.medianMidiFloat);
  }
}
