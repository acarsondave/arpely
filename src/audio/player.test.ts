// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Hit, Score } from './player';

/** The audio clock, moved by hand together with the timers. */
const ctx = { currentTime: 0, state: 'running', outputLatency: 0, destination: {} };
type Struck = { midi: number; at: number; released?: number; cancelled?: true };
let struck: Struck[];
const guitar = {
  pluck: (_out: unknown, midi: number, at: number) => {
    const n: Struck = { midi, at };
    struck.push(n);
    return { release: (t: number) => void (n.released = Math.min(n.released ?? Infinity, t)), glide: () => {}, waver: () => {}, hold: () => void (n.released = undefined), settle: () => {}, cancel: () => void (n.cancelled = true) };
  },
};
vi.mock('./guitar', () => ({ startGuitar: async () => ({ c: ctx, guitar }), warmGuitar: () => {} }));
vi.mock('../app/guitar', () => ({ guitarKind: { ready: async () => 'acoustic' } }));

const player = await import('./player');
const { micOn } = await import('./speaker');

beforeEach(() => {
  struck = [];
  Object.assign(ctx, { currentTime: 0, state: 'running', outputLatency: 0 });
  vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearInterval', 'clearTimeout', 'performance'] });
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const Node = class { connect = (to: unknown) => to; disconnect() {} };
  vi.stubGlobal('GainNode', Node);
  vi.stubGlobal('DynamicsCompressorNode', Node);
});
afterEach(() => {
  micOn(false);
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Lets `sec` pass, with the audio clock running unless `clock` is false. */
async function pass(sec: number, clock = true) {
  for (let i = 0; i < Math.round(sec / 0.05); i++) {
    if (clock) ctx.currentTime += 0.05;
    await vi.advanceTimersByTimeAsync(50);
  }
}
const hit = (t: number): Hit => ({ t, s: 5, midi: 40 + t, gain: 1 });
const eight: Score = { hits: Array.from({ length: 8 }, (_, t) => hit(t)), length: 8 };
/** A press that has to play. */
async function playScore(...args: Parameters<typeof player.playScore>) {
  const p = await player.playScore(...args);
  if (!p) throw new Error('The press was dropped');
  return p;
}
const heard = () => struck.filter((n) => !n.cancelled);
const gaps = (ns: Struck[]) => ns.slice(1).map((n, i) => Math.round((n.at - (ns[i]?.at ?? 0)) * 1000) / 1000);

test('notes land evenly on the audio clock, each letting go the one before it on its string', async () => {
  const onEnd = vi.fn();
  await playScore(eight, { speed: 4, onEnd });
  await pass(1.9);
  expect(gaps(heard())).toEqual(Array(7).fill(0.25));
  expect(struck[0]?.released).toBe(struck[1]?.at);
  expect(onEnd).not.toHaveBeenCalled();
  await pass(0.3);
  expect(onEnd).toHaveBeenCalledExactlyOnceWith(undefined);
});

test('a change of tempo takes hold at once and loses no note', async () => {
  const p = await playScore(eight, { speed: 4, onEnd: () => {} });
  await pass(0.65);
  const before = p.pos();
  p.setSpeed(2);
  expect(p.pos()).toBeCloseTo(before, 6);
  await pass(3);
  expect(heard().map((n) => n.midi)).toEqual([40, 41, 42, 43, 44, 45, 46, 47]);
  expect(gaps(heard()).slice(3)).toEqual([0.5, 0.5, 0.5, 0.5]);
});

test('a looped stretch comes round without a gap until it is let go', async () => {
  const onEnd = vi.fn();
  const p = await playScore(eight, { speed: 4, from: 2, loop: { from: 2, to: 4 }, onEnd });
  await pass(2);
  expect(new Set(heard().map((n) => n.midi))).toEqual(new Set([42, 43]));
  expect(new Set(gaps(heard()))).toEqual(new Set([0.25]));
  expect(p.pos()).toBeGreaterThanOrEqual(2);
  expect(p.pos()).toBeLessThan(4);
  p.setLoop(null);
  await pass(2.5);
  expect(onEnd).toHaveBeenCalledOnce();
});

test('the position is what is heard, not what was sent, on a speaker that lags', async () => {
  const p = await playScore(eight, { speed: 4, onEnd: () => {} });
  await pass(1);
  const near = p.pos();
  ctx.outputLatency = 0.25;
  expect(p.pos()).toBeCloseTo(near - 1, 6);
});

test('the mic turning on stops the guitar before it can be heard as the player’s, and none starts while it is on', async () => {
  const onEnd = vi.fn();
  await playScore(eight, { speed: 4, onEnd });
  await pass(0.5);
  micOn(true);
  expect(onEnd).toHaveBeenCalledOnce();
  expect(struck.every((n) => n.cancelled || (n.released ?? Infinity) <= ctx.currentTime)).toBe(true);
  const count = struck.length;
  await expect(playScore(eight, { speed: 4, onEnd })).rejects.toThrow('Turn the mic off');
  expect(struck).toHaveLength(count);
});

test('a clock that stops mid-way ends playback and says so', async () => {
  const onEnd = vi.fn();
  await playScore(eight, { speed: 1, onEnd });
  await pass(0.5);
  await pass(2, false);
  expect(onEnd).toHaveBeenCalledOnce();
  expect(onEnd.mock.calls[0]?.[0]?.message).toContain('Sound didn’t start');
});

test('a new score replaces the one playing', async () => {
  const first = vi.fn();
  await playScore(eight, { speed: 1, onEnd: first });
  const old = [...struck];
  await playScore(eight, { speed: 1, onEnd: () => {} });
  expect(old.every((n) => n.cancelled || n.released !== undefined)).toBe(true);
  expect(first).toHaveBeenCalledOnce();
});

test('a slower tempo lets a ringing note ring on to the next one, wherever that has moved to', async () => {
  const p = await playScore(eight, { speed: 1, onEnd: () => {} });
  await pass(0.3);
  p.setSpeed(0.5);
  await pass(2);
  const [first, second] = heard();
  expect(second?.at).toBeGreaterThan(1.5);
  expect(first?.released).toBe(second?.at);
});

test('a press whose guitar arrives after a newer press leaves the newer one playing', async () => {
  const onEnd = vi.fn();
  const old = player.playScore(eight, { speed: 1, onEnd: () => {} });
  await playScore(eight, { speed: 1, onEnd });
  expect(await old).toBeNull();
  await pass(1);
  expect(onEnd).not.toHaveBeenCalled();
});

test('a page put away while the guitar loads stays silent', async () => {
  const press = player.playScore(eight, { speed: 1, onEnd: () => {} });
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  expect(await press).toBeNull();
  expect(struck).toHaveLength(0);
});

test('a phone keeps the speaker for a song pressed while the last one fades', async () => {
  const session = { type: 'auto' };
  vi.stubGlobal('navigator', { maxTouchPoints: 5, audioSession: session });
  (await playScore(eight, { speed: 1, onEnd: () => {} })).stop();
  await playScore(eight, { speed: 1, onEnd: () => {} });
  await pass(1);
  expect(session.type).toBe('playback');
});

test('what rings at a loop’s end is let go there', async () => {
  const score: Score = { hits: [hit(0), { ...hit(1), s: 4 }], length: 2 };
  await playScore(score, { speed: 1, loop: { from: 0, to: 2 }, onEnd: () => {} });
  await pass(2.5);
  expect(struck[1]?.released).toBeCloseTo((struck[2]?.at ?? 0), 6);
});

test('notes missed while the page was frozen are left out', async () => {
  await playScore(eight, { speed: 1, onEnd: () => {} });
  await pass(0.2);
  ctx.currentTime += 4;
  await pass(0.1);
  expect(struck.filter((n) => n.at <= ctx.currentTime).map((n) => n.midi)).toEqual([40, 41]);
});

test('starting inside a long chord strikes it again', async () => {
  await playScore({ hits: [hit(0), hit(4)], length: 8 }, { speed: 1, from: 1, onEnd: () => {} });
  expect(struck[0]).toMatchObject({ midi: 40, at: 0.06 });
});
