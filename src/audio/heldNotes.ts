import { CHECK_PROFILES, checkPitch, StableNoteDetector, type PitchFrame } from 'ear-engine';

const { windowSec, maxSpreadCents, minVoicedFraction, minConfidence, toleranceCents } = CHECK_PROFILES.guitar;

/**
 * Turns ear-engine pitch frames into "a note is held": each steady, in-tune note, reported once while it
 * rings, also when it rang before the first frame. Steadiness and the in-tune check are ear-engine's
 * (guitar profile); a note between semitones names nothing. `ringing` is the last one reported, until it stops.
 */
export class HeldNoteListener {
  private readonly steady = new StableNoteDetector({ windowSec, maxSpreadCents, minVoicedFraction, minConfidence });
  ringing: number | null = null;
  /** How far the last reported note sat from its semitone, in cents (minus is flat). */
  cents = 0;

  push(frame: Readonly<PitchFrame>): number | null {
    const status = this.steady.push({ ...frame });
    if (!status.stable || status.medianMidiFloat === null) {
      // Silence or a new attack ends the note, so playing the same note again counts again.
      if (status.reason !== 'unsteady') this.ringing = null;
      return null;
    }
    const midi = Math.round(status.medianMidiFloat);
    const at = { midiFloat: status.medianMidiFloat, confidence: 1, abstain: null };
    if (checkPitch(at, { midi }, { toleranceCents }).verdict !== 'match' || midi === this.ringing) return null;
    this.ringing = midi;
    this.cents = Math.round((status.medianMidiFloat - midi) * 100);
    return midi;
  }
}
