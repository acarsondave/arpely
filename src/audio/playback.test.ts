import { describe, expect, it } from 'vitest';
import type { PitchFrame } from 'ear-engine';
import { HeldNoteListener } from './heldNotes';
import { firstToPlay, judge, type Heard, type Level } from '../drills/playbackQuiz';

const STEP = 0.01;
const NOTE_SEC = 0.5;
const GAP_SEC = 0.1;

/** A played phrase as pitch frames: each note held, then a short silence, as a picked line sounds. */
function play(midis: readonly number[]): PitchFrame[] {
  const out: PitchFrame[] = [];
  let t = 0;
  for (const m of midis) {
    for (let i = 0; i < NOTE_SEC / STEP; i++, t += STEP) out.push({ time: t, hz: 440 * 2 ** ((m - 69) / 12), midiFloat: m, confidence: 0.95, rms: 0.1, abstain: null });
    for (let i = 0; i < GAP_SEC / STEP; i++, t += STEP) out.push({ time: t, hz: null, midiFloat: null, confidence: 0, rms: 0, abstain: 'silence' });
  }
  return out;
}

/** The phrase as the drill runs it: the listener's notes, judged in order until the phrase ends or fails. */
function run(phrase: number[], level: Level, played: readonly number[]): Heard[] {
  const l = new HeldNoteListener();
  const out: Heard[] = [];
  let at = firstToPlay(level);
  for (const f of play(played)) {
    const midi = l.push(f);
    if (midi === null) continue;
    const h = judge(phrase, level, at, midi);
    out.push(h);
    if (h.kind !== 'ok' && h.kind !== 'ignored') break;
    at = h.at;
    if (h.kind === 'ok' && h.done) break;
  }
  return out;
}

const OPEN: Level = { notes: 4, startGiven: false, anyOctave: false, pcs: [0, 2, 4, 5, 7, 9, 11], maxStep: 4 };
const PHRASE = [55, 57, 59, 62]; // G A B D

describe('Play it back, heard through the note listener', () => {
  it('credits the phrase played right', () => {
    const h = run(PHRASE, OPEN, PHRASE);
    expect(h.map((x) => x.kind)).toEqual(['ok', 'ok', 'ok', 'ok']);
    expect(h.at(-1)).toMatchObject({ done: true });
  });

  it('stops at a wrong note and names what was heard', () => {
    expect(run(PHRASE, OPEN, [55, 57, 60, 62]).at(-1)).toEqual({ kind: 'miss', at: 2, heard: 60 });
  });

  it('calls the right note an octave off a near miss, unless the level allows any octave', () => {
    expect(run(PHRASE, OPEN, [55, 57, 47]).at(-1)).toEqual({ kind: 'near', at: 2, heard: 47, dir: 'down' });
    expect(run(PHRASE, { ...OPEN, anyOctave: true }, [55, 57, 47, 62]).map((x) => x.kind)).toEqual(['ok', 'ok', 'ok', 'ok']);
  });

  it('credits a slightly out-of-tune guitar and hears nothing from one between notes', () => {
    // 30 cents flat is inside the guitar profile's 40; 50 cents sits between semitones and names no note.
    expect(run(PHRASE, OPEN, PHRASE.map((m) => m - 0.3)).map((x) => x.kind)).toEqual(['ok', 'ok', 'ok', 'ok']);
    expect(run(PHRASE, OPEN, [55, 56.5, 57])).toEqual([
      { kind: 'ok', at: 1, done: false },
      { kind: 'ok', at: 2, done: false },
    ]);
  });

  it('lets the given start note pass when it is played first', () => {
    const given = { ...OPEN, startGiven: true };
    expect(run(PHRASE, given, PHRASE).map((x) => x.kind)).toEqual(['ignored', 'ok', 'ok', 'ok']);
    expect(run(PHRASE, given, PHRASE.slice(1)).map((x) => x.kind)).toEqual(['ok', 'ok', 'ok']);
    // An octave away too, where the level takes any octave.
    expect(run(PHRASE, { ...given, anyOctave: true }, [43, ...PHRASE.slice(1)]).map((x) => x.kind)).toEqual(['ignored', 'ok', 'ok', 'ok']);
  });

  it('says how far off its semitone each credited note rang', () => {
    const l = new HeldNoteListener();
    const cents: number[] = [];
    for (const f of play([55 - 0.25, 57 + 0.1])) if (l.push(f) !== null) cents.push(l.cents);
    expect(cents).toEqual([-25, 10]);
  });
});
