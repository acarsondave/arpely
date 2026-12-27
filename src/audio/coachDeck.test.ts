import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const opened: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; ended?: () => void }[] = [];
let pressed = false;
let starts: { at: number }[];
vi.mock('./files', () => ({
  unlockFiles: () => pressed,
  render: async (sec: number, draw: (c: unknown) => unknown) => {
    draw({ destination: {}, createGain: () => ({ connect: () => {} }), createBufferSource: () => ({ connect: () => {}, start: (at: number) => starts.push({ at }) }) });
    await new Promise((done) => setTimeout(done, 50));
    return sec;
  },
  openFile: async (_: unknown, ended?: () => void) => {
    const s = { start: vi.fn(async () => {}), stop: vi.fn(), ended };
    opened.push(s);
    return s;
  },
}));
const { FileDeck, playClips } = await import('./coachDeck');

const buffer = { duration: 1 } as AudioBuffer;
beforeEach(() => {
  opened.length = 0;
  starts = [];
  pressed = false;
  vi.useFakeTimers({ toFake: ['setTimeout', 'performance'] });
});
afterEach(() => vi.useRealTimers());

test('the deck runs from the first press on, and not before', async () => {
  const deck = new FileDeck();
  await deck.resume();
  expect(deck.state).toBe('suspended');
  pressed = true;
  await deck.resume();
  await deck.suspend();
  expect(deck.state).toBe('running');
});

test('lines keep their places, and drawing them takes from the silence before the first', async () => {
  const deck = new FileDeck();
  const now = deck.currentTime;
  playClips(deck, [{ buffer, at: now + 0.4 }, { buffer, at: now + 1.7 }]);
  await vi.advanceTimersByTimeAsync(60);
  expect(starts.map((s) => s.at)).toEqual([expect.closeTo(0.4, 6), expect.closeTo(1.7, 6)]);
  expect(opened[0]?.start.mock.calls[0]?.[0]).toBeCloseTo(0.057, 3);
});

test('a line stopped while it is drawn never starts', async () => {
  const deck = new FileDeck();
  const ended = vi.fn();
  playClips(deck, [{ buffer, at: deck.currentTime }], ended)();
  await vi.advanceTimersByTimeAsync(60);
  for (const s of opened) expect(s.start).not.toHaveBeenCalled();
  expect(ended).toHaveBeenCalledOnce();
});

test('the end of a line is told once, whoever ends it', async () => {
  const deck = new FileDeck();
  const ended = vi.fn();
  const stop = playClips(deck, [{ buffer, at: deck.currentTime }], ended);
  await vi.advanceTimersByTimeAsync(60);
  opened[0]?.ended?.();
  stop();
  expect(ended).toHaveBeenCalledOnce();
});
