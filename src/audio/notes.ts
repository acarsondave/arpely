import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { checkSungInterval, NoteListener } from 'ear-engine';
import { guitarPitch, useGuitarPitch } from '../app/guitarPitch';
import { audioInput, inputScript } from './browser';
import { CLICKS } from './click';
import { HeldNoteListener } from './heldNotes';
import { SampleClock } from './sampleClock';
import { SungNoteListener, VOICE } from './sungNotes';
import { refCentsOf } from './tunings';
import { TurnNotes } from './turnNotes';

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

/**
 * Is `sung` the note `semitones` from `root`? Judged by ear-engine with the voice profile, in any
 * octave: a voice an octave under the guitar still sings the right interval.
 */
export const sungRight = (root: number, semitones: number, sung: number) =>
  checkSungInterval({ rootMidi: root, semitones, sungMidiFloat: sung }, { toleranceCents: VOICE.toleranceCents, octave: 'register-free' }).verdict === 'match';

/**
 * Calls `onSung` with each steady sung note (fractional MIDI) while `listening`, once per note, and
 * returns the voice's pitch right now (null in silence) for the screen to draw. `after` is the note the app played just before.
 */
export function useSungNotes(listening: boolean, after: number, onSung: (midi: number) => void): number | null {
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
    const turn = new TurnNotes(() => new SungNoteListener(), after);
    const stop = audioInput.onPitch((frame) => {
      // Quarter-tone steps: the bar moves when the voice does, not on every frame's wobble.
      const shown = frame.midiFloat !== null && frame.confidence >= VOICE.minConfidence ? Math.round(frame.midiFloat * 4) / 4 : null;
      setNow((n) => (n === shown ? n : shown));
      for (const sung of turn.pass(frame)) latest.current(sung);
    });
    return stop;
  }, [listening, after]);
  // A stale reading from the last time it listened never shows: off means silent.
  return listening ? now : null;
}

/**
 * Calls `onNote` with each note played while `listening`: once a pluck, the same note again too, and never one that
 * was already ringing, nor the drill's own click (every note drill plays the `strum` one). With it come how many cents
 * off its semitone it rang and when it was played, about 0.1 s before the call (seconds on the context clock: time it
 * against the click or other notes, never against the wall clock). The latest callback is always the one called.
 *
 * `after` hears held pitches instead of plucks, so a note that already rang counts too, but not the app's own: it is the
 * note the app played last, and `next` the player's second if they start on it too. Only Play it back needs that: a first note played just before the turn counts there (docs/DECISIONS.md).
 *
 * Returns how far the plucks have been listened to, in seconds on the context clock: a busy page gets the sound late, and
 * a note after that point may still be coming. Infinity until there is sound to go by.
 *
 * A note is the one its fret makes in standard tuning, counted from the capo, as in a tab: the drills ask in frets.
 */
export function useHeardNotes(listening: boolean, onNote: (midi: number, cents: number, at: number) => void, { after, next = NaN }: { after?: number; next?: number | undefined } = {}): () => number {
  const latest = useRef(onNote);
  const heardTo = useRef(Infinity);
  const [readHeardTo] = useState(() => () => heardTo.current);
  // A sync can change these mid-drill: it then listens afresh in what the screen now names.
  const now = useGuitarPitch();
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
    // The guitar is tuned with the tuner, so notes are named against its tuning and reference too.
    void guitarPitch().then(({ up, refHz: a4Hz }) => {
      if (left) return;
      if (after !== undefined) {
        const turn = new TurnNotes(() => new HeldNoteListener(), after + up, next + up);
        const off = refCentsOf(a4Hz) / 100; // The shared tracker names pitches against 440.
        stop = audioInput.onPitch((frame) => {
          const heard = turn.pass({ ...frame, midiFloat: frame.midiFloat === null ? null : frame.midiFloat - off });
          // Two can come at once, and the drill has to have taken the first to judge the second.
          for (const midi of heard) flushSync(() => latest.current(midi - up, midi === heard.at(-1) ? turn.listener.cents : 0, frame.time));
        });
        return;
      }
      const clock = new SampleClock();
      let listener: NoteListener | null = null;
      stop = audioInput.onBlock((block, sampleRate, at) => {
        // Another mic can run at another rate; that is a gap too, so the listener it replaces has nothing left to say.
        if (clock.gap(block, sampleRate, at) || !listener) listener = new NoteListener({ sampleRate, a4Hz, clickHz: CLICKS.strum.partials });
        listener.push(block, (note) => latest.current(note.midi - up, Math.round(note.cents), clock.origin + note.at));
        heardTo.current = at + block.length / sampleRate;
      });
    });
    return () => {
      left = true;
      stop?.();
      heardTo.current = Infinity;
    };
  }, [listening, after, next, now.up, now.refHz]);
  return readHeardTo;
}
