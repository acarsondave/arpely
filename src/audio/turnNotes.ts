import type { PitchFrame } from 'ear-engine';
import { OwnNote } from './ownNote';

type Listener = { push(frame: Readonly<PitchFrame>): number | null; ringing: number | null };

/**
 * The player's notes in one turn, from a listener for held pitches and without the app's own (OwnNote). Picking another microphone
 * brings a new clock that starts again near 0. The listener and OwnNote both keep times of the old one, so a time that goes back starts
 * them afresh.
 */
export class TurnNotes<L extends Listener> {
  listener: L;
  private own: OwnNote;
  private readonly fresh: () => { listener: L; own: OwnNote };
  private last = -Infinity;

  /** `after` is the note the app played last, and `next` the player's second if they start on it too. */
  constructor(listen: () => L, after: number, next?: number) {
    this.fresh = () => ({ listener: listen(), own: new OwnNote(after, next) });
    ({ listener: this.listener, own: this.own } = this.fresh());
  }

  /** Takes the next frame; returns the notes to judge, oldest first. */
  pass(frame: Readonly<PitchFrame>): number[] {
    if (frame.time < this.last) ({ listener: this.listener, own: this.own } = this.fresh());
    this.last = frame.time;
    return this.own.pass(frame, this.listener.push(frame), this.listener.ringing);
  }
}
