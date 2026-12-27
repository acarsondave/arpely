/* The guitar notes of ear training. A phone's speaker plays almost nothing of a low string, so each note's overtones are lifted by what it lacks (scripts/ear-lift.mjs). */
import { guitarKind } from '../app/guitar';
import type { Sound } from '../ear/stage';
import type { GuitarKind } from '../store/prefTypes';
import LIFT from './earLift.json';
import { playsFiles } from './files';
import { loadGuitar, startGuitar, type Guitar } from './guitar';
import { playPhrase } from './phrase';

/** [shelf in dB, gain] of a note, the nearest measured one for a guitar tuned out of that range. */
export function liftOf(kind: GuitarKind, midi: number): { shelf: number; gain: number } {
  const notes = LIFT[kind];
  const [shelf = 0, gain = 1] = notes[Math.min(notes.length - 1, Math.max(0, Math.round(midi) - LIFT.lo))] ?? [];
  return { shelf, gain };
}

/** Loads the guitar and starts the speaker, so the first question isn't late. From a press where there is one. Rejects with a SoundProblem. */
export async function readyEarNotes(): Promise<void> {
  if (playsFiles()) await loadGuitar(new OfflineAudioContext(1, 1, 48_000), await guitarKind.ready());
  else await startGuitar(guitarKind.ready());
}

/** Puts `notes` on the guitar from `t0`, each with its lift. */
export function drawEarNotes(kind: GuitarKind, notes: readonly Sound[], guitar: Guitar, out: AudioNode, t0: number) {
  for (const { midi, at, sec } of notes) {
    const { shelf, gain } = liftOf(kind, midi);
    const lift = new BiquadFilterNode(out.context, { type: 'highshelf', frequency: LIFT.shelfHz, gain: shelf });
    lift.connect(out);
    guitar.pluck(lift, midi, t0 + at, gain).release(t0 + at + sec);
  }
}

export const lengthOf = (notes: readonly Sound[]) => Math.max(0, ...notes.map((n) => n.at + n.sec));

/** Plays them now. Resolves and rejects as playPhrase does. */
export async function playEarNotes(notes: readonly Sound[]) {
  const kind = await guitarKind.ready();
  return playPhrase(lengthOf(notes), 1, (guitar, out, t0) => drawEarNotes(kind, notes, guitar, out, t0));
}
