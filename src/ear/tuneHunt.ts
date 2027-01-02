// Finding a tune, one line of it at a time: hear it, sing it, find it, then the whole of it without the tab.
// Shared word for word by Daily Fret and Arpely. Like stages.ts it has no screen: sound and microphone come in from outside.
import { TUNES, TuneFollower, midiAt, type Spot, type Tune } from './notes';
import type { EarRun, Part } from './path';
import { FRESH, Stage, songSound, type EarIo, type Replayed, type Sound } from './stage';

export type TunePhase = 'pick' | 'hear' | 'sing' | 'find' | 'got' | 'whole' | 'done';
export interface TuneState extends Replayed {
  tune: Tune;
  place: 0 | 1;
  start: Spot;
  /** One phrase at a time: hear it, sing it, find it, got it. Then the whole tune without the tab. */
  phase: TunePhase;
  phrase: number;
  /** Where the phrase begins and ends in the tune. */
  from: number;
  to: number;
  /** How many notes are right so far, from the tune's start. */
  at: number;
  /** The notes found, which are the ones written down. */
  best: number;
  /** How many notes fitted: the right ones, those he played again on the way back to them, and those after one that was lost. */
  fitted: number;
  last: 'right' | 'wrong' | 'again' | null;
  /** The phrase's tab is open before it is found. */
  shown: boolean;
  peeked: boolean;
  playing: boolean;
  quiet: boolean;
  /** An earlier tune, played from memory. */
  recall: boolean;
}
const TUNE_BEAT = 0.5;
export class TuneHunt extends Stage<TuneState> {
  private follower: TuneFollower;
  private fromMemory = 0;
  constructor(io: EarIo, part: Part) {
    const tune = TUNES.find((t) => t.id === part.tune) ?? TUNES[0]!, place = part.place ?? 0, start = tune.starts[place], recall = !!part.recall;
    super(io, { tune, place, start, phase: recall ? 'whole' : 'pick', phrase: 0, from: 0, to: 0, at: 0, best: 0, fitted: 0, last: null, shown: false, peeked: false, playing: false, quiet: !io.listen, recall, ...FRESH });
    this.follower = new TuneFollower(tune, midiAt(start));
    this.hear({ picked: (midi) => this.take(midi), guitarNext: () => this.finding });
  }
  /** A tune to find waits for the choice; one from memory starts at once. */
  start(): void { if (this.state.recall) this.whole(); }
  timeUp(): void {}

  choose(id: string): void {
    const tune = TUNES.find((t) => t.id === id);
    if (!tune || this.state.phase !== 'pick') return;
    const start = tune.starts[this.state.place];
    this.follower = new TuneFollower(tune, midiAt(start));
    this.set({ tune, start });
    this.open(0);
  }

  /** The phrase once more, or the first note when the whole tune is to come from memory. The place is kept. */
  again(): void {
    const { phase } = this.state;
    if (phase === 'whole') this.sound(this.firstNote(), () => {});
    else if (phase === 'hear' || phase === 'sing' || phase === 'find') this.sound(this.notes(this.state.from, this.state.to), () => this.goOn());
  }
  /** What he has so far, from the tune's start. */
  mine(): void {
    if (this.state.best && (this.state.phase === 'sing' || this.state.phase === 'find')) this.sound(this.notes(0, this.state.best), () => this.goOn());
  }
  hearTune(): void {
    if (this.state.phase === 'whole' || this.state.phase === 'done') this.sound(this.notes(0, this.state.tune.notes.length), () => {});
  }
  /** Opens the tab of the phrase in hand. */
  show(): void { if (this.state.phase === 'find') this.set({ shown: true, peeked: true }); }
  /** Without a microphone the player says he found it. */
  mark(): void {
    if (!this.state.quiet) return;
    if (this.state.phase === 'find') this.got();
    else if (this.state.phase === 'whole') this.finish();
  }

  run(at: number): EarRun | null {
    const { tune, place, best, peeked, quiet, replays, recall } = this.state, right = recall ? this.fromMemory : best;
    return right ? { at, kind: 'tune', tune: tune.id, place, right, asked: tune.notes.length, replays, ...(recall ? { recall } : {}), ...(peeked ? { peeked } : {}), ...(quiet ? { quiet } : {}) } : null;
  }

  /** Whether his guitar is listened to now. While he sings it isn't: a voice taken for a string would be marked. */
  private get finding(): boolean { return this.state.phase === 'find' || this.state.phase === 'whole'; }
  private firstNote(): Sound[] { return [{ midi: midiAt(this.state.start), at: 0, sec: 1.4 }]; }
  private notes(from: number, to: number): Sound[] {
    const { tune, start } = this.state;
    return songSound({ notes: tune.notes.slice(from, to), beats: tune.beats.slice(from, to) }, midiAt(start), TUNE_BEAT);
  }
  private sound(notes: Sound[], then: () => void): void {
    this.set({ playing: true });
    this.replay(notes, () => { this.set({ playing: false }); then(); });
  }
  private open(phrase: number): void {
    const { tune } = this.state, from = tune.phrases.slice(0, phrase).reduce((a, b) => a + b, 0), to = from + tune.phrases[phrase]!;
    this.clear();
    this.follower.within(from, to);
    this.set({ phase: 'hear', phrase, from, to, at: from, last: null, shown: false, playing: true });
    this.after(this.io.play(this.notes(from, to)), () => this.sing());
  }
  /** As long as the phrase takes, and a breath. */
  private sing(): void {
    this.set({ phase: 'sing', playing: false });
    const last = this.notes(this.state.from, this.state.to).at(-1)!;
    this.after(last.at + last.sec + 1, () => this.set({ phase: 'find' }));
  }
  /** After something was heard again. */
  private goOn(): void { if (this.state.phase !== 'find') this.sing(); }
  private got(): void {
    const { to, tune, phrase } = this.state;
    this.clear();
    this.set({ phase: 'got', at: to, best: to, last: 'right', playing: false });
    this.after(1.2, () => (to < tune.notes.length ? this.open(phrase + 1) : this.whole()));
  }
  private whole(): void {
    const { tune, start } = this.state;
    this.clear();
    this.follower = new TuneFollower(tune, midiAt(start));
    this.set({ phase: 'whole', at: 0, last: null, shown: false, playing: true });
    this.after(this.io.play(this.firstNote()), () => this.set({ playing: false }));
  }
  private finish(): void {
    this.clear();
    this.fromMemory = this.state.tune.notes.length;
    this.set({ phase: 'done', at: this.fromMemory, playing: false });
  }
  private take(midi: number): void {
    if (!this.finding) return;
    const last = this.follower.hear(midi), { at } = this.follower;
    const fitted = this.state.fitted + Number(last !== 'wrong');
    if (this.state.phase === 'find') {
      this.set({ at, best: Math.max(this.state.best, at), last, fitted });
      if (this.follower.done) this.got();
    } else {
      this.fromMemory = Math.max(this.fromMemory, at);
      this.set({ at, last, fitted });
      if (this.follower.done) this.finish();
    }
  }
}
