// @vitest-environment happy-dom
import { act, useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import type { PitchListener } from './analysis';
import { audioInput } from './browser';
import { useHeardNotes, useSungNotes } from './notes';

vi.mock('../store/prefs', async (orig) => ({ ...(await orig<object>()), getPref: () => Promise.resolve(undefined) }));

let mic: PitchListener;
let view: ReturnType<typeof mount>;
/** A pitch held in the mic, on the context clock. */
const hold = (midiFloat: number, from: number, to: number) => {
  for (let time = from; time < to; time += 0.01) mic({ time, hz: 440 * 2 ** ((midiFloat - 69) / 12), midiFloat, confidence: 0.95, rms: 0.1, abstain: null });
};

beforeEach(() => {
  vi.spyOn(audioInput, 'onPitch').mockImplementation((listen) => {
    mic = listen;
    return () => true;
  });
});
afterEach(() => {
  view.unmount();
  vi.restoreAllMocks();
});

it("takes the note sung for the answer, not the app's own note still in the room", () => {
  const sung: number[] = [];
  function Drill() {
    useSungNotes(true, 57, (midi) => void sung.push(Math.round(midi)));
    return null;
  }
  view = mount(<Drill />);
  act(() => hold(57.1, 20, 20.3));
  expect(sung).toEqual([]);
  act(() => hold(63.8, 20.3, 21));
  expect(sung).toEqual([64]);
});

it('lets the drill take an early first note before it judges the second', async () => {
  const heard: number[][] = [];
  function Drill() {
    const [at, setAt] = useState(0);
    useHeardNotes(true, (midi) => {
      heard.push([at, midi]);
      setAt(at + 1);
    }, { after: 57, first: 57 });
    return null;
  }
  view = mount(<Drill />);
  await act(async () => void (await new Promise((done) => setTimeout(done))));
  hold(57, 20, 20.2);
  hold(60, 20.2, 20.6);
  expect(heard).toEqual([[0, 57], [1, 60]]);
});
