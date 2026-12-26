import type { PitchFrame } from 'ear-engine';
import { describe, expect, it } from 'vitest';
import { HeldNoteListener } from './heldNotes';
import { OwnNote } from './ownNote';
import { SungNoteListener } from './sungNotes';

const STEP = 0.01;
type Sound = { midi: number | null; sec: number; rms?: number };

/** What the mic hears from the moment the turn opens, as pitch frames. */
function frames(sounds: readonly Sound[]): PitchFrame[] {
  const out: PitchFrame[] = [];
  for (const { midi, sec, rms = 0.1 } of sounds) for (let i = 0; i < Math.round(sec / STEP); i++) {
    const time = 20 + out.length * STEP;
    out.push(midi === null ? { time, hz: null, midiFloat: null, confidence: 0, rms: 0, abstain: 'silence' } : { time, hz: 440 * 2 ** ((midi - 69) / 12), midiFloat: midi, confidence: 0.95, rms, abstain: null });
  }
  return out;
}

/** The notes taken for the player's, after the app played `own`. */
function mine(own: number, sounds: readonly Sound[], listener: HeldNoteListener | SungNoteListener = new HeldNoteListener()): number[] {
  const rule = new OwnNote(own);
  return frames(sounds).flatMap((f) => rule.pass(f, listener.push(f), listener.ringing) ?? []);
}

describe("the app's last note on a slow speaker", () => {
  it('is never the player, however late it stops or long the room rings', () => {
    expect(mine(57, [{ midi: 57, sec: 0.3 }, { midi: null, sec: 1 }])).toEqual([]);
    expect(mine(57, [{ midi: 57, sec: 0.3 }, { midi: 57, sec: 0.4, rms: 0.01 }, { midi: null, sec: 1 }])).toEqual([]);
  });

  it('leaves the player any other note at once, over it or after it', () => {
    expect(mine(57, [{ midi: 60, sec: 0.2 }, { midi: null, sec: 1 }])).toEqual([60]);
    expect(mine(57, [{ midi: 57, sec: 0.2 }, { midi: 60, sec: 0.5 }])).toEqual([60]);
  });

  it('counts the same note from the player once it has outlasted the speaker', () => {
    expect(mine(57, [{ midi: 57, sec: 0.8 }])).toEqual([57]);
    expect(mine(57, [{ midi: 57, sec: 0.3 }, { midi: null, sec: 0.3 }, { midi: 57, sec: 0.2 }])).toEqual([57]);
  });

  it('is kept out of a sung answer too, which may start before it stops', () => {
    expect(mine(57, [{ midi: 57, sec: 0.3 }, { midi: null, sec: 1 }], new SungNoteListener())).toEqual([]);
    expect(mine(57, [{ midi: 57, sec: 0.3 }, { midi: 61, sec: 1 }], new SungNoteListener())).toEqual([61]);
  });
});
