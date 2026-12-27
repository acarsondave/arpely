/* Joins the ear exercises (src/ear/stages.ts) to the app's one speaker and microphone. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { guitarPitch, playedUp, type GuitarPitch } from '../app/guitarPitch';
import type { EarIo, Sound } from '../ear/stage';
import { audioInput } from './browser';
import { EarListener } from './earListener';
import { lengthOf, playEarNotes, readyEarNotes } from './earNotes';
import { speakerLagMs } from './output';
import { warmNotes } from './phrase';
import { soundProblem } from './speaker';

/** A sound that was asked for: `started` settles once it is heard, or never will be. */
type Asked = { started: Promise<void>; stop: () => void };

export function useEarIo() {
  const asked = useRef<Asked | null>(null);
  const listener = useRef<EarListener | null>(null);
  /** Why nothing is heard, until a sound plays again. */
  const [problem, setProblem] = useState<string | null>(null);

  const sound = useCallback((notes: readonly Sound[], up: number): number => {
    asked.current?.stop();
    const sec = lengthOf(notes);
    if (listener.current) listener.current.deafFor(Infinity);
    let wanted = true;
    let end: (() => void) | undefined;
    const started = playEarNotes(notes.map((n) => ({ ...n, midi: n.midi + up }))).then(
      ({ stop }) => {
        if (!wanted) return stop();
        end = stop;
        setProblem(null);
        listener.current?.deafFor(sec + speakerLagMs() / 1000);
      },
      (err: unknown) => {
        if (!wanted) return;
        console.warn('Ear training could not play its notes.', err);
        setProblem(soundProblem(err));
        listener.current?.deafFor(0);
      },
    );
    asked.current = {
      started,
      stop() {
        wanted = false;
        end?.();
      },
    };
    return sec + speakerLagMs() / 1000;
  }, []);

  const stop = useCallback(() => {
    if (!asked.current) return;
    asked.current.stop();
    asked.current = null;
    listener.current?.deafFor(speakerLagMs() / 1000);
  }, []);

  useEffect(() => {
    warmNotes();
    return () => asked.current?.stop();
  }, []);

  /** Readies the speaker, then gives an exercise its sound and ears. `quiet` leaves the microphone out: the player marks it himself. */
  const open = useCallback(
    async (quiet: boolean): Promise<EarIo> => {
      const [pitch] = await Promise.all([guitarPitch(), readyEarNotes()]);
      const ears = quiet ? null : (listener.current = new EarListener(audioInput, pitch));
      if (quiet) listener.current = null;
      return {
        play: (notes) => sound(notes, playedUp(pitch)),
        stop,
        listen: ears && ((e) => ears.hear(e)),
        rng: Math.random,
        // Counted from when the last sound is heard, not from when it was asked for: a slow speaker must not be talked over.
        later(fn, sec) {
          let timer: ReturnType<typeof setTimeout> | undefined;
          let gone = false;
          void (asked.current?.started ?? Promise.resolve()).then(() => {
            if (!gone) timer = setTimeout(fn, sec * 1000);
          });
          return () => {
            gone = true;
            clearTimeout(timer);
          };
        },
      };
    },
    [sound, stop],
  );
  /** Plays notes on their own, as the lesson does. */
  const play = useCallback((notes: readonly Sound[]) => void guitarPitch().then((pitch: GuitarPitch) => sound(notes, playedUp(pitch))), [sound]);
  const deaf = useCallback(() => listener.current?.deaf ?? false, []);
  return useMemo(() => ({ open, play, stop, deaf, problem }), [open, play, stop, deaf, problem]);
}
export type EarSetup = ReturnType<typeof useEarIo>;
