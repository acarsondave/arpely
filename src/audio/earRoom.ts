/* Joins the ear exercises (src/ear/stages.ts) to the app's one speaker and microphone, and lets them be paused. */
import { guitarPitch, playedUp } from '../app/guitarPitch';
import type { EarIo, Sound } from '../ear/stage';
import { audioInput } from './browser';
import type { DrillLog } from './diagnostics';
import { EarListener } from './earListener';
import { lengthOf, playEarNotes, readyEarNotes } from './earNotes';
import { speakerLagMs } from './output';
import { soundProblem } from './speaker';

/** A sound that was asked for: `started` settles once it is heard, or never will be. */
type Asked = { notes: readonly Sound[]; up: number; started: Promise<void>; stop: () => void; /** On the page's clock, in ms. */ from: number; endsAt: number };
type Timer = { fn: () => void; sec: number; left: number; asked: Asked | null; due: number; id?: ReturnType<typeof setTimeout> };

export class EarRoom {
  private asked: Asked | null = null;
  /** The sound a pause cut off: it plays again from its start. */
  private cut: Asked | null = null;
  private ears: EarListener | null = null;
  /** Openings so far: React may ask twice at once, and the older one can be the later to finish. */
  private openings = 0;
  private readonly timers = new Set<Timer>();
  private paused = false;
  private readonly onProblem: (why: string | null) => void;
  private readonly log: () => Pick<DrillLog, 'event' | 'mark'> | null;

  /** `onProblem` hears why nothing sounds, and null once a sound plays again. `log` is where the diagnostics go. */
  constructor(onProblem: (why: string | null) => void, log: () => Pick<DrillLog, 'event' | 'mark'> | null = () => null) {
    this.onProblem = onProblem;
    this.log = log;
  }

  /** Readies the speaker, then gives an exercise its sound and ears. `quiet` leaves the microphone out: the player marks it himself. */
  async open(quiet: boolean): Promise<EarIo> {
    const mine = ++this.openings;
    const [pitch] = await Promise.all([guitarPitch(), readyEarNotes()]);
    const ears = quiet ? null : new EarListener(audioInput, pitch, this.log);
    if (mine === this.openings) {
      this.ears = ears;
      this.paused = false;
      this.cut = null;
    }
    return {
      play: (notes) => this.sound(notes, playedUp(pitch)),
      stop: () => this.stop(),
      listen: ears && ((e) => ears.hear(e)),
      rng: Math.random,
      later: (fn, sec) => this.later(fn, sec),
    };
  }

  /** Plays notes on their own, as the lesson does. */
  async play(notes: readonly Sound[]) {
    this.sound(notes, playedUp(await guitarPitch()));
  }

  /** The note heard now, as it was asked for; null between sounds. */
  sounding(): number | null {
    const at = this.asked && !this.paused ? (performance.now() - this.asked.from) / 1000 : -1;
    return this.asked?.notes.findLast((n) => at >= n.at && at < n.at + n.sec)?.midi ?? null;
  }

  stop() {
    if (!this.asked) return;
    this.asked.stop();
    this.asked = null;
    this.ears?.deafFor(speakerLagMs() / 1000);
  }

  /** Holds the timers where they are, and hears nothing. */
  pause() {
    if (this.paused) return;
    this.paused = true;
    for (const t of this.timers) {
      if (t.id === undefined) continue;
      clearTimeout(t.id);
      t.id = undefined;
      t.left = Math.max(0, (t.due - performance.now()) / 1000);
    }
    if (this.asked && performance.now() < this.asked.endsAt) {
      this.cut = this.asked;
      this.cut.stop();
    }
    this.ears?.deafFor(Infinity);
  }

  resume() {
    if (!this.paused) return;
    this.paused = false;
    this.ears?.deafFor(0);
    const cut = this.cut;
    this.cut = null;
    if (cut && cut === this.asked) {
      this.sound(cut.notes, cut.up);
      for (const t of this.timers) if (t.asked === cut) Object.assign(t, { asked: this.asked, left: t.sec });
    }
    for (const t of this.timers) this.run(t);
  }

  private sound(notes: readonly Sound[], up: number): number {
    this.asked?.stop();
    this.log()?.mark('sound', notes.map((n) => n.midi).join(' '));
    const sec = lengthOf(notes);
    this.ears?.deafFor(Infinity);
    let wanted = true;
    let end: (() => void) | undefined;
    const over = (endsAt: number, deafSec: number, why: string | null) => {
      asked.endsAt = endsAt;
      asked.from = why ? Infinity : endsAt - sec * 1000;
      this.onProblem(why);
      this.ears?.deafFor(deafSec);
    };
    const started = playEarNotes(notes.map((n) => ({ ...n, midi: n.midi + up }))).then(
      ({ stop }) => {
        if (!wanted) return stop();
        end = stop;
        const heard = sec + speakerLagMs() / 1000;
        over(performance.now() + heard * 1000, heard, null);
      },
      (err: unknown) => {
        if (!wanted) return;
        console.warn('Ear training could not play its notes.', err);
        over(0, 0, soundProblem(err));
        this.log()?.mark('sound-error', err instanceof Error ? err.message : undefined);
      },
    );
    const stop = () => {
      wanted = false;
      end?.();
      end = undefined;
    };
    const asked: Asked = { notes, up, started, stop, from: Infinity, endsAt: Infinity };
    this.asked = asked;
    return sec + speakerLagMs() / 1000;
  }

  /** Counted from when the last sound is heard, not from when it was asked for: a slow speaker must not be talked over. */
  private later(fn: () => void, sec: number): () => void {
    const t: Timer = { fn, sec, left: sec, asked: this.asked, due: 0 };
    this.timers.add(t);
    if (!this.paused) this.run(t);
    return () => {
      this.timers.delete(t);
      clearTimeout(t.id);
    };
  }

  private run(t: Timer) {
    void (t.asked?.started ?? Promise.resolve()).then(() => {
      if (this.paused || t.id !== undefined || !this.timers.has(t)) return;
      t.due = performance.now() + t.left * 1000;
      t.id = setTimeout(() => {
        this.timers.delete(t);
        t.fn();
      }, t.left * 1000);
    });
  }
}
