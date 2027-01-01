// What every exercise stands on: its sound, its microphone, its timers, and what it leaves behind.
// Shared word for word by Daily Fret and Arpely, where it is the top of stages.ts: here a file has a length limit.
import { NOTE_GAP, type Song } from './notes';
import type { EarRun } from './path';
import type { Held } from './turn';

export interface Sound { midi: number; at: number; sec: number }
export interface Ears {
  /** The note being held, on every frame of the microphone. */
  held?: (note: Held | null) => void;
  /** A note picked on the guitar, once. */
  picked?: (midi: number) => void;
  /** Whether the guitar is what is waited for now. It is listened for harder then, also under somebody humming along. */
  guitarNext?: () => boolean;
}
/** The app's side. While its own sound is in the room, and a little after, it must pass nothing on, and forget what it heard. */
export interface EarIo {
  /** Stops what was sounding and plays this. Seconds until it is over. */
  play(notes: readonly Sound[]): number;
  stop(): void;
  /** Null without a microphone: the player marks it himself. */
  listen: ((ears: Ears) => () => void) | null;
  rng: () => number;
  /** Calls back after so many seconds; returns how to cancel it. */
  later: (fn: () => void, sec: number) => () => void;
}

/** Outside the test everything may be heard again as often as somebody likes, before an answer as well as after it. */
export interface Replayed {
  replays: number;
  /** Sounding again because it was asked for. The app stops its clock for this. */
  replaying: boolean;
}
export const FRESH: Replayed = { replays: 0, replaying: false };

export abstract class Stage<S extends Replayed> {
  state: S;
  private readonly watchers = new Set<() => void>();
  private readonly timers = new Set<() => void>();
  private unlisten: (() => void) | null = null;
  protected over = false;
  protected readonly io: EarIo;
  constructor(io: EarIo, state: S) {
    this.io = io;
    this.state = state;
  }

  readonly subscribe = (fn: () => void): (() => void) => {
    this.watchers.add(fn);
    return () => this.watchers.delete(fn);
  };
  readonly get = (): S => this.state;

  /** What it leaves behind, or null when nothing was done. Asked at any moment: somebody may leave halfway. */
  abstract run(at: number): EarRun | null;

  end(): void {
    this.over = true;
    this.clear();
    this.unlisten?.();
    this.unlisten = null;
    this.io.stop();
  }

  protected set(next: Partial<S>): void {
    this.state = { ...this.state, ...next };
    for (const fn of this.watchers) fn();
  }
  protected after(sec: number, fn: () => void): void {
    const cancel = this.io.later(() => {
      this.timers.delete(cancel);
      if (!this.over) fn();
    }, sec);
    this.timers.add(cancel);
  }
  protected clear(): void {
    for (const cancel of this.timers) cancel();
    this.timers.clear();
    if (this.state.replaying) this.state = { ...this.state, replaying: false };
  }
  /** Sounds it again, instead of whatever was about to happen, and then goes on. */
  protected replay(notes: readonly Sound[], then: () => void): void {
    this.clear();
    this.set({ replays: this.state.replays + 1, replaying: true } as Partial<S>);
    this.after(this.io.play(notes), () => {
      this.set({ replaying: false } as Partial<S>);
      then();
    });
  }
  protected hear(ears: Ears): void {
    this.unlisten?.();
    this.unlisten = this.io.listen?.(ears) ?? null;
  }
}

const RING = 1.3;
export const pairSound = (root: number, next: number): Sound[] => [{ midi: root, at: 0, sec: NOTE_GAP + 0.1 }, { midi: next, at: NOTE_GAP, sec: RING }];
export function songSound(song: Pick<Song, 'notes' | 'beats'>, root: number, beat = 0.55): Sound[] {
  let at = 0;
  return song.notes.map((n, i) => {
    const sec = song.beats[i]! * beat, s = { midi: root + n, at, sec: sec + 0.08 };
    at += sec;
    return s;
  });
}
