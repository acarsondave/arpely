// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { FileSound } from './files';
import type { Hit, Score } from './player';

type Drawn = { sec: number; notes: { midi: number; at: number }[] };
/** An element on the test's clock, with the notes of the take it plays. */
type Fake = FileSound & { take: Drawn; el: { volume: number; playbackRate: number; currentTime: number } };
let takes: Fake[];
let drawing: Drawn;
/** Takes that fail to load, by their order. */
let bad: number[];
let opened: number;
/** How long the element keeps the page waiting, and a render takes. */
const START_MS = 40;
const RENDER_MS = 80;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

vi.mock('./guitar', () => ({
  loadGuitar: async () => ({
    pluck: (_: unknown, midi: number, at: number) => {
      const n = { midi, at };
      drawing.notes.push(n);
      return { release: () => {}, glide: () => {}, waver: () => {}, hold: () => {}, settle: () => {}, cancel: () => void drawing.notes.splice(drawing.notes.indexOf(n), 1) };
    },
  }),
  warmGuitar: () => {},
}));
vi.mock('../app/guitar', () => ({ guitarKind: { ready: async () => 'acoustic' } }));
vi.mock('./files', () => ({
  playsFiles: () => true,
  sleep: wait,
  LEAD_SEC: 0.01,
  MAX_SEC: 20,
  async render(sec: number, draw: (c: unknown) => unknown) {
    const take: Drawn = (drawing = { sec, notes: [] });
    const stops: { t: number; go: () => void }[] = [];
    const c = { currentTime: 0, suspend: (t: number) => new Promise<void>((go) => stops.push({ t, go })), resume: () => {} };
    await draw(c);
    for (const s of stops) {
      c.currentTime = s.t;
      drawing = take;
      s.go();
      await Promise.resolve();
    }
    await wait(RENDER_MS);
    return take;
  },
  async openFile(take: Drawn) {
    if (bad.includes(opened++)) throw new Error('It never loaded');
    let base = 0;
    let since: number | null = null;
    let over = false;
    let rate = 1;
    let halted = false;
    const now = () => Math.min(take.sec, base + (since === null ? 0 : ((performance.now() - since) / 1000) * rate));
    const settle = () => {
      base = now();
      if (since !== null) since = performance.now();
    };
    const s = {
      take,
      now,
      el: {
        volume: 1,
        get currentTime() { return now(); },
        set currentTime(t: number) { base = t; },
        get playbackRate() { return rate; },
        set playbackRate(r: number) { settle(); rate = r; },
      },
      async start(from = 0) {
        base = from;
        await wait(START_MS);
        if (!over) since = performance.now();
      },
      stop: () => (settle(), (since = null), void (over = true)),
      over: () => over || now() >= take.sec,
      halted: () => halted,
      halt: () => (settle(), (since = null), void (halted = true)),
    };
    takes.push(s as unknown as Fake);
    return s;
  },
}));

const { playScore } = await import('./player');
const { micOn } = await import('./speaker');

beforeEach(() => {
  takes = [];
  bad = [];
  opened = 0;
  vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearInterval', 'clearTimeout', 'performance'] });
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const Node = class { connect = (to: unknown) => to; disconnect() {} };
  for (const name of ['GainNode', 'DynamicsCompressorNode', 'OfflineAudioContext']) vi.stubGlobal(name, Node);
});
afterEach(() => {
  micOn(false);
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const score: Score = { hits: Array.from({ length: 800 }, (_, t): Hit => ({ t, s: t % 6, midi: t, gain: 1 })), length: 800 };
const pass = (sec: number) => vi.advanceTimersByTimeAsync(sec * 1000);
async function press(o: Partial<Parameters<typeof playScore>[1]> = {}) {
  const onEnd = vi.fn();
  const asked = playScore(score, { speed: 8, onEnd, ...o });
  asked.catch(() => undefined);
  await pass(0.3);
  const p = await asked;
  if (!p) throw new Error('The press was dropped');
  return { p, onEnd };
}
/** The takes that can be heard. */
const heard = () => takes.filter((t) => !t.over() && t.el.volume > 0);

test('the place in the score runs on evenly while one take hands over to the next', async () => {
  const { p, onEnd } = await press();
  const from = p.pos();
  for (let t = 1; t <= 80; t++) {
    await pass(0.5);
    expect(Math.abs(p.pos() - from - t * 4)).toBeLessThan(0.1);
    expect(heard()).toHaveLength(1);
  }
  expect(takes.length).toBeGreaterThan(1);
  expect(onEnd).not.toHaveBeenCalled();
});

test('every take has the right note at the right moment', async () => {
  await press();
  await pass(8);
  for (const { take } of takes) {
    const at = new Map(take.notes.map((n) => [n.midi, n.at]));
    const [first] = take.notes;
    if (!first) throw new Error('An empty take');
    for (const [midi, t] of at) expect(t).toBeCloseTo(first.at + (midi - first.midi) / 8, 6);
  }
  expect(takes[1]?.take.notes.length).toBeGreaterThan(80);
  expect(Math.max(...takes.map((t) => t.take.sec))).toBeLessThanOrEqual(20);
});

test('a loop comes round evenly, across takes too', async () => {
  const { p } = await press({ from: 16, loop: { from: 16, to: 32 } });
  const start = p.pos() - 16;
  for (let t = 1; t <= 60; t++) {
    await pass(0.25);
    const off = (p.pos() - 16 - start - t * 2 + 1600) % 16;
    expect(Math.min(off, 16 - off)).toBeLessThan(0.1);
  }
});

test.each([
  [96, 0.15],
  [96, 0.25],
  [92, 0.15],
  [92, 0.4],
])('a loop from %i set %f s before its end still comes round, close to the end of the score', async (from, before) => {
  const short: Score = { hits: score.hits.slice(0, 100), length: 100 };
  const onEnd = vi.fn();
  const asked = playScore(short, { speed: 4, from: from - 4, onEnd });
  await pass(0.3);
  const p = await asked;
  if (!p) throw new Error('The press was dropped');
  const to = from + 4;
  await pass((to - p.pos()) / 4 - before);
  p.setLoop({ from, to });
  for (let t = 0; t < 40; t++) {
    await pass(0.25);
    expect(p.pos()).toBeGreaterThanOrEqual(from - 0.01);
    expect(p.pos()).toBeLessThanOrEqual(to + 0.01);
  }
  expect(onEnd).not.toHaveBeenCalled();
  expect(heard()).toHaveLength(1);
});

test('a loop let go just before its end plays on past it', async () => {
  const { p } = await press({ from: 16, loop: { from: 16, to: 32 } });
  await pass((32 - p.pos()) / 8 - 0.1);
  p.setLoop(null);
  await pass(2);
  expect(p.pos()).toBeCloseTo(47.2, 0);
});

test('a change of tempo is heard at once, and the take drawn for it plays at its own pitch and pace', async () => {
  const { p } = await press();
  await pass(1);
  const at = p.pos();
  p.setSpeed(4);
  expect(p.pos()).toBeCloseTo(at, 6);
  await pass(0.1);
  expect(p.pos() - at).toBeCloseTo(0.4, 1);
  await pass(1.9);
  expect(p.pos() - at).toBeCloseTo(8, 0);
  expect(heard().map((t) => t.el.playbackRate)).toEqual([1]);
});

test('a jump lands on its place, and the last of several wins', async () => {
  const { p } = await press();
  p.seek(100);
  p.seek(200);
  expect(p.pos()).toBe(200);
  await pass(1.12);
  expect(p.pos()).toBeCloseTo(208, 0);
  expect(heard()).toHaveLength(1);
});

test('a drag through the song draws a few takes, not one for every move, and sounds soon after', async () => {
  const { p, onEnd } = await press();
  // The second of these is overtaken: its failure is nobody's.
  bad = [2];
  for (let i = 0; i < 150; i++) {
    p.seek(100 + i);
    await pass(0.016);
  }
  expect(opened).toBeLessThan(35);
  await pass(0.3);
  expect(heard()).toHaveLength(1);
  expect(p.pos()).toBeGreaterThan(249);
  await pass(3);
  expect(p.pos()).toBeCloseTo(274, -1);
  expect(onEnd).not.toHaveBeenCalled();
});

test('tempo changed over and over keeps playing', async () => {
  const { p, onEnd } = await press();
  for (let i = 0; i < 60; i++) {
    p.setSpeed(i % 2 ? 8 : 7);
    await pass(0.15);
  }
  await pass(1);
  expect(onEnd).not.toHaveBeenCalled();
  expect(heard()).toHaveLength(1);
});

test('a loop let go just before the end of the score ends there, without going round again', async () => {
  const short: Score = { hits: score.hits.slice(0, 40), length: 40 };
  const onEnd = vi.fn();
  const asked = playScore(short, { speed: 4, from: 36, loop: { from: 36, to: 40 }, onEnd });
  await pass(0.3);
  const p = await asked;
  await pass((40 - (p?.pos() ?? 0)) / 4 - 0.15);
  p?.setLoop(null);
  await pass(0.3);
  expect(heard()).toHaveLength(0);
  expect(onEnd).toHaveBeenCalledExactlyOnceWith(undefined);
});

test('it ends at the end of the score, once', async () => {
  const { onEnd } = await press({ from: 760 });
  await pass(4.5);
  expect(onEnd).not.toHaveBeenCalled();
  await pass(0.6);
  expect(onEnd).toHaveBeenCalledExactlyOnceWith(undefined);
});

test('the mic silences it at once, even while its first take starts', async () => {
  const { onEnd } = await press();
  micOn(true);
  await pass(0.1);
  expect(onEnd).toHaveBeenCalledOnce();
  micOn(false);
  const asked = playScore(score, { speed: 8, onEnd: () => {} });
  const refused = expect(asked).rejects.toThrow('Turn the mic off');
  await pass(0.1);
  micOn(true);
  expect(heard()).toHaveLength(0);
  await pass(0.3);
  await refused;
  expect(heard()).toHaveLength(0);
  expect(takes.every((t) => t.over())).toBe(true);
});

test.each([1, 3.9])('a pause from the Mac at %f s stops it, and no later take starts by itself', async (at) => {
  const { onEnd } = await press();
  await pass(at);
  (takes[0] as unknown as { halt: () => void }).halt();
  await pass(8);
  expect(onEnd).toHaveBeenCalledExactlyOnceWith(undefined);
  expect(heard()).toHaveLength(0);
});
