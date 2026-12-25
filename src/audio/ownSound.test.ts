// @vitest-environment happy-dom
/*
 * The app never hears its own guitar as the player's. Everything that scores playing reads the one mic (browser.ts), so
 * this runs that mic against the real player: from the moment the browser is asked for it until it is off again, no
 * note of the app's is sounding or due.
 */
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { FakeTrack, fakeStream } from './input.fixture';
import type { Hit, Score } from './player';

const ctx = { currentTime: 0, state: 'running', outputLatency: 0, destination: {} };
type Struck = { at: number; released: number; cancelled: boolean };
let struck: Struck[] = [];
const guitar = {
  pluck: (_out: unknown, _midi: number, at: number) => {
    const n: Struck = { at, released: Infinity, cancelled: false };
    struck.push(n);
    return { release: (t: number) => void (n.released = Math.min(n.released, t)), glide: () => {}, waver: () => {}, hold: () => {}, settle: () => {}, cancel: () => void (n.cancelled = true) };
  },
};
/** Notes sounding now or still to come. */
const left = () => struck.filter((n) => !n.cancelled && n.released > ctx.currentTime);

vi.mock('./guitar', () => ({ startGuitar: async () => ({ c: ctx, guitar }), warmGuitar: () => {} }));
vi.mock('../app/guitar', () => ({ guitarKind: { ready: async () => 'acoustic' } }));
vi.mock('./graph', () => ({ createGraph: () => graph }));

const asked = vi.fn();
let answer: (s: MediaStream) => void = () => {};
const graph = {
  sampleRate: 48000, running: true, held: false, resume: async () => {}, onStopped: () => () => {}, connect: async () => {}, swap: () => {},
  now: () => 0, click: () => () => {}, latency: () => null, close: async () => {},
};

vi.stubGlobal('AudioContext', vi.fn());
vi.stubGlobal('AudioWorkletNode', vi.fn());
Object.defineProperty(navigator, 'mediaDevices', {
  value: { getUserMedia: () => { asked(left().length); return new Promise((done) => (answer = done)); }, enumerateDevices: async () => [], addEventListener() {}, removeEventListener() {} },
});
const Node = class { connect = (to: unknown) => to; disconnect() {} };
vi.stubGlobal('GainNode', Node);
vi.stubGlobal('DynamicsCompressorNode', Node);

const { audioInput } = await import('./browser');
const { playScore } = await import('./player');

const riff: Score = { hits: Array.from({ length: 8 }, (_, t): Hit => ({ t, s: 5, midi: 40 + t, gain: 1 })), length: 8 };

beforeEach(() => {
  struck = [];
  asked.mockClear();
  ctx.currentTime = 0;
});
afterEach(() => audioInput.stop());

test('turning the mic on silences a riff before the browser is asked to listen', async () => {
  const onEnd = vi.fn();
  await playScore(riff, { speed: 4, onEnd });
  ctx.currentTime = 0.4;
  expect(left().length).toBeGreaterThan(0);
  const live = audioInput.start();
  await vi.waitFor(() => expect(asked).toHaveBeenCalled());
  expect(asked).toHaveBeenCalledWith(0);
  expect(onEnd).toHaveBeenCalledOnce();
  answer(fakeStream(new FakeTrack('Built-in')));
  await live;
  expect(audioInput.getState().status).toBe('live');
  expect(left()).toHaveLength(0);
});

test('nothing plays while the mic listens or is being asked for, and it plays again once the mic is off', async () => {
  const live = audioInput.start();
  await vi.waitFor(() => expect(asked).toHaveBeenCalled());
  await expect(playScore(riff, { speed: 4, onEnd: () => {} })).rejects.toThrow('Turn the mic off');
  answer(fakeStream(new FakeTrack('Built-in')));
  await live;
  await expect(playScore(riff, { speed: 4, onEnd: () => {} })).rejects.toThrow('Turn the mic off');
  expect(struck).toHaveLength(0);
  await audioInput.stop();
  (await playScore(riff, { speed: 4, onEnd: () => {} }))?.stop();
  expect(struck.length).toBeGreaterThan(0);
});

test('a press still loading its guitar when the mic turns on stays silent', async () => {
  const press = playScore(riff, { speed: 4, onEnd: () => {} });
  const live = audioInput.start();
  await expect(press).rejects.toThrow('Turn the mic off');
  expect(struck).toHaveLength(0);
  await vi.waitFor(() => expect(asked).toHaveBeenCalled());
  answer(fakeStream(new FakeTrack('Built-in')));
  await live;
});
