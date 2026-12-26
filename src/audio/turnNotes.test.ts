import { expect, it } from 'vitest';
import { HeldNoteListener } from './heldNotes';
import { SungNoteListener } from './sungNotes';
import { TurnNotes } from './turnNotes';

/** What the turn hears in a pitch held from `from` to `to`, seconds on the context clock. */
const hold = (turn: TurnNotes<HeldNoteListener | SungNoteListener>, midiFloat: number, from: number, to: number) => {
  const heard: number[] = [];
  for (let time = from; time < to; time += 0.01) heard.push(...turn.pass({ time, hz: 440 * 2 ** ((midiFloat - 69) / 12), midiFloat, confidence: 0.95, rms: 0.1, abstain: null }));
  return heard.map(Math.round);
};

it.each([
  ['played', () => new HeldNoteListener()],
  ['sung', () => new SungNoteListener()],
])('hears a note %s after the microphone changed mid-turn, which starts the clock again', (_, listen) => {
  const turn = new TurnNotes<HeldNoteListener | SungNoteListener>(listen, 57);
  expect(hold(turn, 64, 320, 320.5)).toEqual([64]);
  expect(hold(turn, 62, 0.1, 1)).toEqual([62]);
});

it("tells the app's own note from the player's on the new microphone too", () => {
  const turn = new TurnNotes(() => new HeldNoteListener(), 57);
  hold(turn, 64, 320, 320.5);
  expect(hold(turn, 57, 0.1, 0.4)).toEqual([]);
  expect(hold(turn, 57, 0.4, 1)).toEqual([57]);
});
