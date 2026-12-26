import type { PitchFrame } from 'ear-engine';
import { describe, expect, it } from 'vitest';
import { HeldNoteListener } from './heldNotes';
import { OwnNote } from './ownNote';
import { SungNoteListener } from './sungNotes';

const STEP = 0.01;
/** `fade` in dB a second. */
type Sound = { midi: number | null; sec: number; rms?: number; fade?: number };
/** What a room leaves of the app's note, once cut off. */
const echo = (midi: number): Sound => ({ midi, sec: 0.4, rms: 0.03, fade: 80 });

/** What the mic hears from the moment the turn opens, as pitch frames. */
function frames(sounds: readonly Sound[]): PitchFrame[] {
  const out: PitchFrame[] = [];
  for (const { midi, sec, rms = 0.1, fade = 0 } of sounds) for (let i = 0; i < Math.round(sec / STEP); i++) {
    const time = 20 + out.length * STEP;
    out.push(midi === null ? { time, hz: null, midiFloat: null, confidence: 0, rms: 0, abstain: 'silence' } : { time, hz: 440 * 2 ** ((midi - 69) / 12), midiFloat: midi, confidence: 0.95, rms: rms * 10 ** ((-fade * i * STEP) / 20), abstain: null });
  }
  return out;
}

/** The notes taken for the player's, after the app played `own`. */
function mine(own: number, sounds: readonly Sound[], listener: HeldNoteListener | SungNoteListener = new HeldNoteListener(), next?: number): number[] {
  const rule = new OwnNote(own, next);
  return frames(sounds).flatMap((f) => rule.pass(f, listener.push(f), listener.ringing));
}

describe("the app's last note on a slow speaker", () => {
  it('is never the player, however late it stops or long the room rings', () => {
    expect(mine(57, [{ midi: 57, sec: 0.3 }, { midi: null, sec: 1 }])).toEqual([]);
    expect(mine(57, [{ midi: 57, sec: 0.3 }, echo(57), { midi: null, sec: 1 }])).toEqual([]);
  });

  it('leaves the player any other note at once, over it or after it', () => {
    expect(mine(57, [{ midi: 60, sec: 0.2 }, { midi: null, sec: 1 }])).toEqual([60]);
    expect(mine(57, [{ midi: 57, sec: 0.2 }, { midi: 60, sec: 0.5 }])).toEqual([60]);
  });

  it('is not taken for the player as another note comes in over it or its echo, whenever that is', () => {
    for (const listener of [() => new HeldNoteListener(), () => new SungNoteListener()]) for (const sec of [0.1, 0.15, 0.2, 0.25, 0.3]) {
      expect(mine(57, [{ midi: 57.2, sec }, { midi: 60, sec: 0.6 }], listener())).toEqual([60]);
      expect(mine(57, [{ midi: 57.2, sec }, echo(57.2), { midi: 57.2, sec: 0.03 }, { midi: 60, sec: 0.6 }], listener())).toEqual([60]); // The new note's level shows before its pitch.
    }
  });

  it('leaves a first note played early to the player, though it has faded by then', () => {
    expect(mine(57, [{ midi: 57, sec: 0.42, fade: 35 }, { midi: null, sec: 1 }])).toEqual([57]);
  });

  it('is given to the player by the note due after it, in a phrase that starts on it, and by no other', () => {
    const early = [{ midi: 57, sec: 0.2 }, { midi: 60, sec: 0.5 }, { midi: 57, sec: 0.5 }];
    expect(mine(57, early, new HeldNoteListener(), 60)).toEqual([57, 60, 57]);
    expect(mine(57, early, new HeldNoteListener(), 62)).toEqual([60, 57]);
    expect(mine(57, early.slice(0, 1), new HeldNoteListener(), 60)).toEqual([]);
  });

  it('lets in a player far quieter than the speaker', () => {
    expect(mine(57, [{ midi: 57, sec: 0.3 }, { midi: 57, sec: 1, rms: 0.01 }])).toEqual([57]);
  });

  it('counts the same note from the player once it has outlasted the speaker', () => {
    expect(mine(57, [{ midi: 57, sec: 0.8 }])).toEqual([57]);
    expect(mine(57, [{ midi: 57, sec: 0.3 }, { midi: null, sec: 0.3 }, { midi: 57, sec: 0.2 }])).toEqual([57]);
  });

  it('is kept out of a sung answer too, which may start before it stops', () => {
    expect(mine(57, [{ midi: 57, sec: 0.3 }, { midi: null, sec: 1 }], new SungNoteListener())).toEqual([]);
    expect(mine(57, [{ midi: 57, sec: 0.3 }, { midi: 61, sec: 1 }], new SungNoteListener())).toEqual([61]);
  });

  it('waits afresh when another mic brings another clock', () => {
    const rule = new OwnNote(57);
    const listener = new HeldNoteListener();
    const later = frames([{ midi: null, sec: 0.5 }]).map((f) => ({ ...f, time: f.time + 300 }));
    const heard = [...later, ...frames([{ midi: 57, sec: 0.8 }])].flatMap((f) => rule.pass(f, listener.push(f), listener.ringing));
    expect(heard).toEqual([57]);
  });
});
