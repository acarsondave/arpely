// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { InputAnalysis, type PitchListener } from './analysis';
import { audioInput } from './browser';
import { useHeardNotes } from './notes';
import { rereads } from '../store/db';
import { picked, withClicks } from './pluck.fixture';

// The tuner's reference and the capo as the device keeps them. `gate` holds the read back, as slow storage would.
const pref = vi.hoisted(() => ({ refHz: undefined as unknown, capo: undefined as unknown, tuning: undefined as unknown, gate: Promise.resolve() }));
vi.mock('../store/prefs', async (orig) => ({ ...(await orig<object>()), getPref: (k: 'refHz' | 'capo' | 'tuning') => pref.gate.then(() => pref[k]) }));

type Block = Parameters<typeof audioInput.onBlock>[0];
type Heard = { midi: number; cents: number; at: number };
const SR = 48000;

/** Whoever listens to the mic right now. */
const mic = new Set<Block>();
const pitches = new Set<PitchListener>();
let view: ReturnType<typeof mount>;
let heard: Heard[];

function Drill({ on = true, to = heard, after }: { on?: boolean; to?: Heard[]; after?: number }) {
  useHeardNotes(on, (midi, cents, at) => void to.push({ midi, cents, at }), { after });
  return null;
}
const ready = () => act(() => new Promise<void>((done) => setTimeout(done)));
/** The settings stay in memory between tests, so they are read again as after a sync. */
const reread = () => {
  rereads.forEach((r) => r());
  return ready();
};
const open = async () => {
  await reread();
  view = mount(<Drill />);
  await ready();
};
/** `audio` in the mic from `at` seconds on the context clock. */
const play = (audio: Float32Array, at: number) => {
  for (let i = 0; i < audio.length; i += 512) for (const listen of mic) listen(audio.subarray(i, i + 512), SR, at + i / SR);
};

beforeEach(() => {
  mic.clear();
  pitches.clear();
  heard = [];
  pref.refHz = undefined;
  pref.capo = undefined;
  pref.tuning = undefined;
  pref.gate = Promise.resolve();
  vi.spyOn(audioInput, 'onBlock').mockImplementation((listen) => {
    mic.add(listen);
    return () => mic.delete(listen);
  });
  vi.spyOn(audioInput, 'onPitch').mockImplementation((listen) => {
    pitches.add(listen);
    return () => pitches.delete(listen);
  });
});
afterEach(() => {
  view.unmount();
  vi.restoreAllMocks();
});

describe('useHeardNotes, with the real listener', () => {
  it('names each note once, with how far off it rang and when it was played', async () => {
    await open();
    play(picked([55, 57.2], 0.6), 100); // G, then an A 20 cents sharp: 0.3 and 0.9 s in.
    expect(heard.map((n) => n.midi)).toEqual([55, 57]);
    expect(Math.abs(heard[0]?.cents ?? NaN)).toBeLessThan(5);
    expect(heard[1]?.cents).toBeGreaterThan(15);
    expect(heard[1]?.cents).toBeLessThan(25);
    expect(heard[0]?.at).toBeCloseTo(100.3, 1);
    expect(heard[1]?.at).toBeCloseTo(100.9, 1);
  });

  it('keeps to the clock when the mic was away in between', async () => {
    await open();
    const audio = picked([55, 57], 0.6);
    play(audio, 100);
    play(audio, 200);
    expect(heard.map((n) => n.midi)).toEqual([55, 57, 55, 57]);
    expect(heard[2]?.at).toBeCloseTo(200.3, 1);
    expect(heard[3]?.at).toBeCloseTo(200.9, 1);
  });

  it("names notes against the tuner's reference", async () => {
    pref.refHz = 432;
    await open();
    const low = 12 * Math.log2(432 / 440); // A guitar tuned to 432 is 32 cents flat of one tuned to 440.
    play(picked([55 + low, 57 + low], 0.6), 100);
    expect(heard.map((n) => n.midi)).toEqual([55, 57]);
    for (const n of heard) expect(Math.abs(n.cents)).toBeLessThan(5);
  });

  it('counts frets from the capo, and reads a bad setting as none', async () => {
    pref.capo = 2;
    await open();
    play(picked([57, 59], 0.6), 100);
    expect(heard.map((n) => n.midi)).toEqual([55, 57]);
    view.unmount();
    pref.capo = 'x';
    await open();
    play(picked([57], 0.6), 200);
    expect(heard.at(-1)?.midi).toBe(57);
  });

  it('counts frets on a guitar tuned down as a whole, and stays in standard for a tuning whose strings moved apart', async () => {
    pref.tuning = 'Half step down';
    await open();
    play(picked([54, 56], 0.6), 100);
    expect(heard.map((n) => n.midi)).toEqual([55, 57]);
    view.unmount();
    pref.tuning = 'Drop D';
    await open();
    play(picked([55], 0.6), 200);
    expect(heard.at(-1)?.midi).toBe(55);
  });

  it("never takes the drill's own click for a note, or for the ringing string picked again", async () => {
    await open();
    play(withClicks(new Float32Array(3 * SR), [0.3, 0.9, 1.5, 2.1]), 100);
    expect(heard).toEqual([]);
    const rung = [69, 75, 76, 81]; // Told nothing about the click, the listener hears two to four notes in each of these.
    rung.forEach((midi, i) => { play(withClicks(picked([midi], 2.6), [0.9, 1.5, 2.1]), 200 + 100 * i); });
    expect(heard.map((n) => n.midi)).toEqual(rung);
  });

  it('tells the latest callback', async () => {
    await open();
    const later: Heard[] = [];
    view.render(<Drill to={later} />);
    play(picked([55], 0.6), 100);
    expect([heard.length, later.length]).toEqual([0, 1]);
  });

  it('counts a note that already rang only for a drill that asks for held notes, and never the one the app just played', async () => {
    await open();
    const input = new InputAnalysis(SR, pitches, mic);
    const early = picked([57], 1).subarray(0.5 * SR); // Picked 0.2 s before anyone listened.
    const ring = (sec = 1) => { for (let i = 0; i < Math.min(early.length, sec * SR); i += 512) input.push(early.subarray(i, i + 512), 100 + i / SR); };
    ring();
    expect(heard).toEqual([]);
    const turn = async (after: number, sec?: number) => {
      await reread();
      for (const on of [false, true]) view.render(<Drill after={after} on={on} />);
      await ready();
      ring(sec);
    };
    await turn(40);
    pref.capo = 2;
    await turn(40);
    await turn(55, 0.3); // The app's own, two frets up with the capo.
    expect(heard.map((n) => n.midi)).toEqual([57, 55]);
    view.render(<Drill on={false} />);
    expect([mic.size, pitches.size]).toEqual([0, 0]);
  });

  it("hears held notes against the tuner's reference too, where 440 would refuse them", async () => {
    pref.refHz = 430;
    await reread();
    view = mount(<Drill after={40} />);
    await ready();
    const input = new InputAnalysis(SR, pitches, mic);
    const flat = picked([57 + 12 * Math.log2(430 / 440) - 0.05], 1);
    for (let i = 0; i < flat.length; i += 512) input.push(flat.subarray(i, i + 512), 100 + i / SR);
    expect(heard.map((n) => n.midi)).toEqual([57]);
    expect(Math.abs(heard[0]?.cents ?? NaN)).toBeLessThan(12);
  });

  it('listens afresh when a sync changes the tuning mid-drill', async () => {
    await open();
    pref.tuning = 'Half step down';
    await reread();
    play(picked([54], 0.6), 100);
    expect(heard.map((n) => n.midi)).toEqual([55]);
  });

  it('stops when the drill stops listening', async () => {
    await open();
    expect(mic.size).toBe(1);
    view.render(<Drill on={false} />);
    expect(mic.size).toBe(0);
  });

  it('never starts for a drill that closed while the reference was read', async () => {
    let read = () => {};
    pref.gate = new Promise((done) => (read = done));
    view = mount(<Drill />);
    view.unmount();
    read();
    await pref.gate;
    await new Promise((done) => setTimeout(done));
    expect(mic.size).toBe(0);
  });
});
