import { useEffect, useRef, useState } from 'react';
import { CHECK_PROFILES, checkSungInterval, NoteListener, StableNoteDetector } from 'ear-engine';
import { getPref } from '../store/prefs';
import { audioInput, inputScript } from './browser';
import { CLICKS } from './click';
import { HeldNoteListener } from './heldNotes';
import { SampleClock } from './sampleClock';
import { capoOf, refCentsOf, REF_DEFAULT } from './tunings';

declare global {
  // Fixture mode's way to play a note into the drill.
  var __arpelyPlay: ((midi: number, cents?: number) => void) | undefined;
  // Fixture mode's view of the phrase Play it back asked for, which the screen never prints.
  var __arpelyPhrase: readonly number[] | undefined;
}

/** Hands the asked phrase to fixture mode, so a scripted run can play it back; a no-op with a real mic. */
export const showFixturePhrase = (phrase: readonly number[]) => {
  if (inputScript) globalThis.__arpelyPhrase = phrase;
};

const VOICE = CHECK_PROFILES.voice;

/**
 * Is `sung` the note `semitones` from `root`? Judged by ear-engine with the voice profile, in any
 * octave: a voice an octave under the guitar still sings the right interval.
 */
export const sungRight = (root: number, semitones: number, sung: number) =>
  checkSungInterval({ rootMidi: root, semitones, sungMidiFloat: sung }, { toleranceCents: VOICE.toleranceCents, octave: 'register-free' }).verdict === 'match';

/**
 * Calls `onSung` with each steady sung note (fractional MIDI) while `listening`, once per note, and
 * returns the voice's pitch right now (null in silence) for the screen to draw.
 */
export function useSungNotes(listening: boolean, onSung: (midi: number) => void): number | null {
  const latest = useRef(onSung);
  useEffect(() => {
    latest.current = onSung;
  });
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!listening) return;
    if (inputScript) {
      globalThis.__arpelyPlay = (midi) => {
        setNow(midi);
        latest.current(midi);
      };
      return () => {
        globalThis.__arpelyPlay = undefined;
      };
    }
    const steady = new StableNoteDetector({ windowSec: VOICE.windowSec, maxSpreadCents: VOICE.maxSpreadCents, minVoicedFraction: VOICE.minVoicedFraction, minConfidence: VOICE.minConfidence });
    let held = false;
    const stop = audioInput.onPitch((frame) => {
      // Quarter-tone steps: the bar moves when the voice does, not on every frame's wobble.
      const shown = frame.midiFloat !== null && frame.confidence >= VOICE.minConfidence ? Math.round(frame.midiFloat * 4) / 4 : null;
      setNow((n) => (n === shown ? n : shown));
      const status = steady.push({ ...frame });
      if (!status.stable || status.medianMidiFloat === null) {
        if (status.reason !== 'unsteady') held = false;
        return;
      }
      if (held) return;
      held = true;
      latest.current(status.medianMidiFloat);
    });
    return stop;
  }, [listening]);
  // A stale reading from the last time it listened never shows: off means silent.
  return listening ? now : null;
}

/**
 * Calls `onNote` with each note played while `listening`: once a pluck, the same note again too, and never one that
 * was already ringing, nor the drill's own click (every note drill plays the `strum` one). With it come how many cents
 * off its semitone it rang and when it was played, about 0.1 s before the call (seconds on the context clock: time it
 * against the click or other notes, never against the wall clock). The latest callback is always the one called.
 *
 * `held` hears held pitches instead of plucks, so a note that already rang counts too. Only Play it back needs that:
 * a first note played just before the turn counts there (docs/DECISIONS.md).
 *
 * Returns how far the plucks have been listened to, in seconds on the context clock: a busy page gets the sound late, and
 * a note after that point may still be coming. Infinity until there is sound to go by.
 *
 * With a capo on, a note is the one its fret makes counted from the capo, as in a tab: the drills ask in frets.
 */
export function useHeardNotes(listening: boolean, onNote: (midi: number, cents: number, at: number) => void, { held = false } = {}): () => number {
  const latest = useRef(onNote);
  const heardTo = useRef(Infinity);
  const [readHeardTo] = useState(() => () => heardTo.current);
  useEffect(() => {
    latest.current = onNote;
  });
  useEffect(() => {
    if (!listening) return;
    if (inputScript) {
      globalThis.__arpelyPlay = (midi, cents = 0) => latest.current(midi, cents, performance.now() / 1000);
      return () => {
        globalThis.__arpelyPlay = undefined;
      };
    }
    let stop: (() => void) | undefined;
    let left = false;
    // The guitar is tuned to the tuner's reference, so notes are named against it too. Unreadable, it is 440, as in the tuner.
    void Promise.all([getPref('refHz').then(refCentsOf, () => 0), getPref('capo').then(capoOf, () => 0)]).then(([cents, capo]) => {
      if (left) return;
      if (held) {
        const listener = new HeldNoteListener();
        stop = audioInput.onPitch((frame) => {
          const midi = listener.push(frame);
          if (midi !== null) latest.current(midi - capo, listener.cents, frame.time);
        });
        return;
      }
      const a4Hz = REF_DEFAULT * 2 ** (cents / 1200);
      const clock = new SampleClock();
      let listener: NoteListener | null = null;
      stop = audioInput.onBlock((block, sampleRate, at) => {
        // Another mic can run at another rate; that is a gap too, so the listener it replaces has nothing left to say.
        if (clock.gap(block, sampleRate, at) || !listener) listener = new NoteListener({ sampleRate, a4Hz, clickHz: CLICKS.strum.partials });
        listener.push(block, (note) => latest.current(note.midi - capo, Math.round(note.cents), clock.origin + note.at));
        heardTo.current = at + block.length / sampleRate;
      });
    });
    return () => {
      left = true;
      stop?.();
      heardTo.current = Infinity;
    };
  }, [listening, held]);
  return readHeardTo;
}
