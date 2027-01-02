/* The microphone side of ear training: which note is held, and whether a voice or a string made it. Deaf while the app itself sounds. */
import { HeldNotes, type HeldNote } from 'ear-engine';
import type { GuitarPitch } from '../app/guitarPitch';
import type { Ears } from '../ear/stage';
import { isPlayed, isSung, isSurelyString, type Held } from '../ear/turn';
import type { DrillLog } from './diagnostics';
import type { AudioInput } from './input';
import { SampleClock } from './sampleClock';
import { inTail } from './tail';

/** The room goes on ringing for a moment after the speaker stops. */
const ROOM_SEC = 0.3;
/** A picked note is believed after this long. In a tune notes are shorter than in a single question, so this is quicker than isPlayed (src/ear/turn.ts). */
const PICKED_SEC = 0.2;
const LIKELY_SEC = 0.35;
/** Odds of a voice, as in src/ear/turn.ts. A note too short to be judged stands at one half. */
const LIKELY_STRING = 0.3;
const NOT_JUDGED = 0.5;
/** Sung this long, a note is judged as an answer (src/ear/turn.ts). */
const SUNG_SEC = 0.45;

/** A held note as its fret: counted from the capo or the tuning, like every note the drills name. It grows with the note it is made from. */
class Fretted implements Held {
  readonly of: HeldNote;
  private readonly up: number;
  constructor(of: HeldNote, up: number) {
    this.of = of;
    this.up = up;
  }
  get midi() {
    return this.of.midi - this.up;
  }
  get sec() {
    return this.of.sec;
  }
  get voice() {
    return this.of.voice;
  }
}

export class EarListener {
  private readonly input: Pick<AudioInput, 'clock' | 'onBlock'>;
  private readonly pitch: GuitarPitch;
  private readonly clock = new SampleClock();
  private notes: HeldNotes | null = null;
  private ears: Ears = {};
  /** On the page's clock, in ms. Infinity while a sound is on its way to the speaker. */
  private deafUntil = 0;
  private last: Fretted | null = null;
  private told = false;
  /** When it last wasn't the guitar's turn, on the clock of `notes`. A note from before that is most likely still the singing: no answer. */
  private sangUntil = -1;
  /** For the diagnostics: the lowest odds of a voice while the note lasted, and whether the exercise ever took it for a string. */
  private low = 1;
  private string = false;
  /** The note began where singing was asked for. */
  private singing = false;
  private readonly log: () => Pick<DrillLog, 'event'> | null;

  constructor(input: Pick<AudioInput, 'clock' | 'onBlock'>, pitch: GuitarPitch, log: () => Pick<DrillLog, 'event'> | null = () => null) {
    this.input = input;
    this.pitch = pitch;
    this.log = log;
  }

  /** Listens until the function it returns is called. */
  hear(ears: Ears): () => void {
    this.ears = ears;
    this.forget();
    const stop = this.input.onBlock((block, sampleRate, at) => this.take(block, sampleRate, at));
    return () => {
      stop();
      this.forget();
    };
  }

  /** Passes nothing on until the app's own sound, `sec` seconds more of it, is over and the room is quiet. */
  deafFor(sec: number) {
    this.deafUntil = performance.now() + (sec + ROOM_SEC) * 1000;
  }
  get deaf(): boolean {
    return performance.now() < this.deafUntil;
  }

  private forget() {
    this.notes = null;
    this.over();
  }

  /** The note held has ended: it goes into the diagnostics. A shorter one counts for nothing anywhere. */
  private over() {
    const { last } = this;
    this.last = null;
    if (!last || last.sec < PICKED_SEC) return;
    const hundredth = (x: number) => Math.round(x * 100) / 100;
    const sung = last.sec >= SUNG_SEC && (this.singing ? !isSurelyString(last) : isSung(last));
    const as = this.string ? 'string' : sung ? 'voice' : 'neither';
    this.log()?.event({ kind: 'held', midi: hundredth(last.midi), ms: Math.round(last.sec * 1000), voice: hundredth(last.voice), low: hundredth(this.low), by: last.of.by, as });
  }

  private take(block: Float32Array, sampleRate: number, at: number) {
    // A busy page gets the sound late, so what counts is when it was in the room.
    const now = this.input.clock?.now() ?? at;
    const heardAt = performance.now() - (now - at) * 1000;
    if (heardAt < this.deafUntil || inTail(at, now)) return this.forget();
    if (this.clock.gap(block, sampleRate, at) || !this.notes) {
      this.over();
      this.notes = new HeldNotes({ sampleRate, a4Hz: this.pitch.refHz });
      this.sangUntil = -1;
    }
    this.notes.expectString = this.ears.guitarNext?.() ?? false;
    this.notes.push(block, ({ note, time }) => {
      if (this.ears.guitarNext?.() === false) this.sangUntil = time;
      const held = note && (note === this.last?.of ? this.last : new Fretted(note, this.pitch.up));
      this.pick(held);
      this.ears.held?.(held);
    });
  }

  private pick(note: Fretted | null) {
    if (note !== this.last) {
      // Too short to be sure about, and over: it was still a note.
      if (this.last && !this.told && this.last.voice <= NOT_JUDGED && this.last.sec >= PICKED_SEC) {
        this.tell(this.last);
      }
      this.over();
      this.last = note;
      this.told = false;
      this.string = false;
      this.singing = this.ears.guitarNext?.() === false;
      this.low = 1;
    }
    if (!note) return;
    // Where singing is asked for only a sure string is one, and its last look decides (Strings in src/ear/turn.ts).
    this.string = this.singing ? isSurelyString(note) && note.sec >= SUNG_SEC : this.string || isPlayed(note);
    if (note.sec >= PICKED_SEC) this.low = Math.min(this.low, note.voice);
    if (this.told) return;
    if ((note.of.by === 'string' && note.sec >= PICKED_SEC) || (note.voice < LIKELY_STRING && note.sec >= LIKELY_SEC)) {
      this.tell(note);
    }
  }

  private tell(note: Fretted) {
    this.told = true;
    if (note.of.start < this.sangUntil || !this.ears.picked) return;
    this.string = true;
    this.ears.picked(Math.round(note.midi));
  }
}
