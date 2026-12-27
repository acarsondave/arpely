/* The microphone side of ear training: which note is held, and whether a voice or a string made it. Deaf while the app itself sounds. */
import { HeldNotes, type HeldNote } from 'ear-engine';
import type { GuitarPitch } from '../app/guitarPitch';
import type { Ears } from '../ear/stage';
import type { Held } from '../ear/turn';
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

  constructor(input: Pick<AudioInput, 'clock' | 'onBlock'>, pitch: GuitarPitch) {
    this.input = input;
    this.pitch = pitch;
  }

  /** Listens until the function it returns is called. */
  hear(ears: Ears): () => void {
    this.ears = ears;
    this.forget();
    return this.input.onBlock((block, sampleRate, at) => this.take(block, sampleRate, at));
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
    this.last = null;
  }

  private take(block: Float32Array, sampleRate: number, at: number) {
    // A busy page gets the sound late, so what counts is when it was in the room.
    const now = this.input.clock?.now() ?? at;
    const heardAt = performance.now() - (now - at) * 1000;
    if (heardAt < this.deafUntil || inTail(at, now)) return this.forget();
    if (this.clock.gap(block, sampleRate, at) || !this.notes) {
      this.last = null;
      this.notes = new HeldNotes({ sampleRate, a4Hz: this.pitch.refHz });
    }
    this.notes.expectString = this.ears.guitarNext?.() ?? false;
    this.notes.push(block, ({ note }) => {
      const held = note && (note === this.last?.of ? this.last : new Fretted(note, this.pitch.up));
      this.pick(held);
      this.ears.held?.(held);
    });
  }

  private pick(note: Fretted | null) {
    if (note !== this.last) {
      // Too short to be sure about, and over: it was still a note.
      if (this.last && !this.told && this.last.voice <= NOT_JUDGED && this.last.sec >= PICKED_SEC) this.ears.picked?.(Math.round(this.last.midi));
      this.last = note;
      this.told = false;
    }
    if (!note || this.told) return;
    if ((note.of.by === 'string' && note.sec >= PICKED_SEC) || (note.voice < LIKELY_STRING && note.sec >= LIKELY_SEC)) {
      this.told = true;
      this.ears.picked?.(Math.round(note.midi));
    }
  }
}
