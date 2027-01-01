// The exercises themselves, without a screen: what sounds, what is listened for, and when to go on.
// Shared word for word by Daily Fret and Arpely; each draws them its own way. Sound, microphone and randomness come in from outside.
import {
  INTERVALS, NOTE_GAP, ORDER, PLAYS, PLAY_EVERY, TUNES, TuneFollower, learnQuestion, midiAt, tellSet, testSet,
  type HeardPair, type IntervalId, type Question, type Range, type Song, type Spot, type Tune,
} from './notes';
import { knownWith, type EarRun, type Part } from './path';
import { Turn, VOICE_OK, isSurelyString, offBy, type Held, type Hint, type Phase, type Verdict } from './turn';
import { FRESH, Stage, pairSound, songSound, type EarIo, type Replayed, type Sound } from './stage';

export { songSound, type EarIo, type Ears, type Sound } from './stage';

// ---------------------------------------------------------------- find your note

export interface FindState extends Replayed { phase: 'hum' | 'match' | 'done'; n: number; of: number; hint: Hint; there: boolean; playing: boolean }
/** Around the note that was hummed: further out each time, low and high in turn. */
const AROUND = [0, 3, -3, 6, -5, 9];
export class FindNote extends Stage<FindState> {
  private centre = 0;
  private want = 0;
  private spent: Held | null = null;
  private late = false;
  private readonly sung: number[] = [];
  constructor(io: EarIo) {
    super(io, { phase: 'hum', n: 0, of: AROUND.length, hint: null, there: false, playing: false, ...FRESH });
    this.hear({ held: (note) => this.take(note) });
  }

  again(): void {
    if (this.state.phase !== 'match' || this.state.there) return;
    this.set({ playing: true, hint: null });
    this.replay(this.wanted(), () => this.set({ playing: false }));
  }

  /** Its time is up: what was found so far is the range. */
  timeUp(): void { this.late = true; }

  /** Too high or too low to sing: that is what this step is for. */
  skip(): void {
    if (this.state.phase === 'match') this.go();
  }

  run(at: number): EarRun | null {
    if (this.state.phase !== 'done' && !this.late) return null;
    if (!this.sung.length) return this.io.listen ? null : { at, kind: 'note', quiet: true };
    return { at, kind: 'note', replays: this.state.replays, lo: Math.round(Math.min(...this.sung)) - 1, hi: Math.round(Math.max(...this.sung)) + 2 };
  }

  private take(note: Held | null): void {
    if (!note || note === this.spent || note.sec < 0.45 || this.state.there) return;
    if (isSurelyString(note)) {
      if (this.state.hint !== 'sing-first') this.set({ hint: 'sing-first' });
      return;
    }
    if (this.state.phase === 'hum') {
      if (note.sec < 0.7) return;
      this.spent = note;
      this.centre = note.midi;
      this.sung.push(note.midi);
      this.set({ there: true, hint: null });
      this.after(0.9, () => { this.set({ phase: 'match', there: false }); this.next(); });
      return;
    }
    if (this.state.phase !== 'match') return;
    const off = offBy(note.midi, this.want);
    if (Math.abs(off) <= VOICE_OK) {
      this.spent = note;
      this.sung.push(note.midi);
      this.set({ there: true, hint: null });
      this.after(0.9, () => this.go());
    } else {
      const hint: Hint = off < 0 ? 'higher' : 'lower';
      if (hint !== this.state.hint) this.set({ hint });
    }
  }
  private go(): void {
    if (this.state.n + 1 >= AROUND.length) this.set({ phase: 'done', there: false });
    else { this.set({ n: this.state.n + 1, there: false, hint: null }); this.next(); }
  }
  private next(): void {
    this.clear();
    this.want = Math.round(this.centre + AROUND[this.state.n]!);
    this.set({ playing: true, hint: null });
    this.after(this.io.play(this.wanted()), () => this.set({ playing: false }));
  }
  /** The guitar plays it in its own octave: any octave of the voice counts. */
  private wanted(): Sound[] {
    let midi = Math.round(this.want);
    while (midi < 45) midi += 12;
    while (midi > 64) midi -= 12;
    return [{ midi, at: 0, sec: 1.4 }];
  }
}

// ---------------------------------------------------------------- learn one interval

export interface LearnState extends Replayed {
  n: number;
  right: number;
  asked: number;
  question: Question;
  song: Song;
  /** 'song' and 'first' are the app sounding; then the turn; 'verdict' ends the question. */
  phase: 'song' | 'first' | Exclude<Phase, 'done'> | 'verdict';
  hint: Hint;
  fretsOff: number | null;
  verdict: Verdict | null;
  /** The second note may be drawn on the neck before it is found. */
  shape: boolean;
  quiet: boolean;
  /** No more questions: time is up, or the set is full. */
  full: boolean;
}
export const LEARN_MOST = 10;
/** With no answer for this long the first note sounds again, seconds. */
const REPEAT_AFTER = 9;
export class LearnSet extends Stage<LearnState> {
  private turn: Turn;
  private stopping = false;
  readonly part: Part;
  private readonly range: Range;
  constructor(io: EarIo, part: Part, range: Range, song: string) {
    const on = part.on!, question = learnQuestion(on, part.level, range, null, io.rng);
    super(io, {
      n: 1, right: 0, asked: 0, question, song: INTERVALS[on].songs.find((s) => s.id === song) ?? INTERVALS[on].songs[0]!,
      phase: 'song', hint: null, fretsOff: null, verdict: null, shape: part.level === 0, quiet: !io.listen, full: false, ...FRESH,
    });
    this.part = part;
    this.range = range;
    this.turn = new Turn(question);
    this.hear({ held: (note) => this.take(note), guitarNext: () => this.turn.phase === 'play-root' || this.turn.phase === 'play-next' });
  }

  start(): void { this.open(this.part.level < 3); }
  /** After this question there is no other one. */
  timeUp(): void { this.stopping = true; }

  /** What sounded last, once more. What was sung or played so far stays. */
  again(): void {
    const { phase, question: q, full } = this.state;
    if (phase === 'song') return this.open(true, true);
    if (phase !== 'verdict') return this.first(true);
    this.replay(pairSound(q.rootMidi, q.nextMidi), () => { if (!full) this.after(1.2, () => this.next()); });
  }
  /** Hear the song from this note, and go on where it was. */
  hearSong(): void { if (this.state.phase !== 'verdict') this.open(true, true); }
  useSong(id: string): void {
    const song = INTERVALS[this.part.on!].songs.find((s) => s.id === id);
    if (!song) return;
    this.set({ song });
    this.hearSong();
  }

  /** Go on without waiting for the microphone. */
  skip(): void {
    if (this.state.phase === 'song' || this.state.phase === 'first') return;
    this.turn.skip();
    this.follow();
  }
  /** Without a microphone the player says how it went. */
  mark(right: boolean): void {
    if (this.state.quiet && this.state.phase !== 'verdict') this.settle({ right, off: null, sang: null, rootRight: right, guitar: null });
  }
  next(): void {
    if (this.state.phase !== 'verdict' || this.state.full) return;
    this.clear();
    const question = learnQuestion(this.part.on!, this.part.level, this.range, this.state.question, this.io.rng);
    this.turn = new Turn(question);
    this.set({ n: this.state.n + 1, question, verdict: null, hint: null, fretsOff: null, shape: this.part.level === 0 });
    this.open(false);
  }

  run(at: number): EarRun | null {
    const { asked, right, song, quiet, replays } = this.state;
    return asked ? { at, kind: 'learn', on: this.part.on, level: this.part.level, right, asked, replays, song: song.id, ...(quiet ? { quiet } : {}) } : null;
  }

  private open(withSong: boolean, asked = false): void {
    if (!withSong) return this.first();
    this.set({ phase: 'song', hint: null });
    this.sound(songSound(this.state.song, this.state.question.rootMidi), asked, () => this.after(0.9, () => this.first()));
  }
  private first(asked = false): void {
    this.set({ phase: 'first', hint: null });
    this.sound([{ midi: this.state.question.rootMidi, at: 0, sec: 1.5 }], asked, () => {
      this.set({ phase: this.turn.phase as LearnState['phase'] });
      if (!this.state.quiet) this.nudge();
    });
  }
  private sound(notes: readonly Sound[], asked: boolean, then: () => void): void {
    if (asked) return this.replay(notes, then);
    this.clear();
    this.after(this.io.play(notes), then);
  }
  private nudge(): void {
    this.after(REPEAT_AFTER, () => { if (this.state.phase === 'sing-root') this.first(); });
  }
  private take(note: Held | null): void {
    const { phase } = this.state;
    if (phase === 'song' || phase === 'first' || phase === 'verdict') return;
    if (this.turn.hear(note)) this.follow();
  }
  private follow(): void {
    const { turn } = this;
    if (turn.phase === 'done') return this.settle(turn.verdict());
    if (turn.phase !== this.state.phase) this.clear();
    this.set({ phase: turn.phase, hint: turn.hint, fretsOff: turn.fretsOff, shape: this.state.shape || (turn.phase === 'play-next' && turn.fretsOff !== null) });
  }
  private settle(verdict: Verdict): void {
    this.clear();
    const asked = this.state.asked + 1, full = this.stopping || asked >= LEARN_MOST;
    this.set({ phase: 'verdict', verdict, asked, right: this.state.right + Number(verdict.right), shape: true, hint: null, fretsOff: null, full });
    let wait = 1.8;
    if (!verdict.right) wait = this.io.play(pairSound(this.state.question.rootMidi, this.state.question.nextMidi)) + 1.6;
    if (!full) this.after(wait, () => this.next());
  }
}

// ---------------------------------------------------------------- tell them apart, and the practice test

export interface TellState extends Replayed {
  n: number;
  of: number;
  question: HeardPair;
  known: readonly IntervalId[];
  /** How often it has sounded. At most three times in the test. */
  plays: number;
  playing: boolean;
  gut: IntervalId | null;
  answer: IntervalId | null;
  /** The final answer is in, and whether it was right. Always null in the test until the end. */
  verdict: boolean | null;
  right: number;
  asked: number;
  gutRight: number;
  per: Partial<Record<IntervalId, [number, number]>>;
  test: boolean;
  full: boolean;
}
export const TELL_MOST = 12;
export class TellSet extends Stage<TellState> {
  private readonly questions: HeardPair[];
  private stopping = false;
  private mixed = 0;
  readonly part: Part;
  constructor(io: EarIo, part: Part) {
    const test = part.kind === 'test';
    const known = test ? ORDER : knownWith(part.on!);
    const questions = test ? testSet(io.rng) : tellSet(known, part.level === 0, TELL_MOST, io.rng);
    super(io, {
      n: 1, of: questions.length, question: questions[0]!, known, plays: 0, playing: false, gut: null, answer: null, verdict: null,
      right: 0, asked: 0, gutRight: 0, per: {}, test, full: false, ...FRESH,
    });
    this.part = part;
    this.questions = questions;
  }
  start(): void { this.play(); }
  timeUp(): void { if (!this.state.test) this.stopping = true; }

  /** Once more, as often as somebody likes. Only the test counts its plays. */
  again(): void {
    const { plays, test, question: q, verdict } = this.state;
    if (test || !plays) return;
    this.set({ plays: plays + 1, playing: true });
    this.replay(pairSound(q.rootMidi, q.nextMidi), () => {
      this.set({ playing: false });
      if (verdict !== null && !this.state.full) this.after(1.2, () => this.advance());
    });
    this.after(NOTE_GAP + 0.25, () => { this.heardBoth = true; });
  }
  pick(id: IntervalId): void {
    const { state: s } = this;
    if (s.test) {
      if (!s.full && s.plays > 0) this.set({ gut: s.gut ?? id, answer: id });
      return;
    }
    if (s.answer || !this.heardBoth) return;
    if (!s.gut) {
      // A second tap straight away is no second answer.
      this.heardBoth = false;
      this.clear();
      this.set({ gut: id });
      this.after(0.7, () => { this.heardBoth = true; this.play(); });
      return;
    }
    this.settle(id);
  }
  /** Test: on to the next one before its time is up. */
  next(): void {
    const { test, answer, verdict, full } = this.state;
    if (full) return;
    if (test ? answer : verdict !== null) { this.clear(); if (test) this.settle(answer!); else this.advance(); }
  }

  run(at: number): EarRun | null {
    const { asked, right, gutRight, per, test, replays } = this.state;
    if (!asked) return null;
    return test ? { at, kind: 'test', right, asked, per, mixed: this.mixed } : { at, kind: 'tell', on: this.part.on, level: this.part.level, right, asked, replays, gut: gutRight, mixed: this.mixed };
  }

  private heardBoth = false;
  private play(): void {
    const { question: q, plays, test } = this.state;
    this.set({ plays: plays + 1, playing: true });
    const sec = this.io.play(pairSound(q.rootMidi, q.nextMidi));
    this.after(NOTE_GAP + 0.25, () => { this.heardBoth = true; });
    this.after(sec, () => this.set({ playing: false }));
    if (test) this.after(PLAY_EVERY, () => (plays + 1 < PLAYS ? this.play() : this.settle(this.state.answer)));
  }
  private settle(answer: IntervalId | null): void {
    const { state: s } = this, want = s.question.interval, right = answer === want;
    this.clear();
    if (!right && answer && answer !== 'P8' && want !== 'P8') this.mixed++;
    const [r, a] = s.per[want] ?? [0, 0];
    const asked = s.asked + 1, full = asked >= s.of || this.stopping;
    this.set({
      playing: false, answer, verdict: s.test ? null : right, asked, right: s.right + Number(right), gutRight: s.gutRight + Number(s.gut === want),
      per: { ...s.per, [want]: [r + Number(right), a + 1] }, full,
    });
    if (full) return;
    if (s.test) return this.advance();
    let wait = 1.3;
    if (!right) wait = this.io.play(pairSound(s.question.rootMidi, s.question.nextMidi)) + 1.2;
    this.after(wait, () => this.advance());
  }
  private advance(): void {
    const n = this.state.n + 1;
    this.heardBoth = false;
    this.io.stop();
    this.set({ n, question: this.questions[n - 1]!, plays: 0, gut: null, answer: null, verdict: null });
    this.after(0.5, () => this.play());
  }
}

// ---------------------------------------------------------------- find a tune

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
    super(io, { tune, place, start, phase: recall ? 'whole' : 'pick', phrase: 0, from: 0, to: 0, at: 0, best: 0, last: null, shown: false, peeked: false, playing: false, quiet: !io.listen, recall, ...FRESH });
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
  restart(): void {
    if (this.state.phase === 'whole') this.whole();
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
    return songSound({ notes: tune.notes.slice(from, to), beats: tune.beats.slice(from, to) } as unknown as Song, midiAt(start), TUNE_BEAT);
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
    if (this.state.phase === 'find') {
      this.set({ at, best: Math.max(this.state.best, at), last });
      if (this.follower.done) this.got();
    } else {
      this.fromMemory = Math.max(this.fromMemory, at);
      this.set({ at, last });
      if (this.follower.done) this.finish();
    }
  }
}
