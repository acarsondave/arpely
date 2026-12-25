import { afterEach, beforeEach, expect, test, vi } from 'vitest';

let made: FakeContext[];
/** The contexts whose clock never moves, by the order they were made in. */
let dead: Set<number>;
class FakeContext {
  state = 'suspended';
  opened = performance.now();
  n = made.push(this) - 1;
  get currentTime() {
    return dead.has(this.n) ? 0 : (performance.now() - this.opened) / 1000;
  }
  async resume() {
    this.state = 'running';
  }
  async close() {
    this.state = 'closed';
  }
}

let output: typeof import('./output');
let speaker: typeof import('./speaker');
let outputsChange: () => void;
const activation = { isActive: true };
beforeEach(async () => {
  made = [];
  dead = new Set();
  activation.isActive = true;
  vi.useFakeTimers({ toFake: ['setTimeout', 'performance'] });
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal('navigator', { userActivation: activation, mediaDevices: { addEventListener: (_: string, f: () => void) => (outputsChange = f) } });
  vi.resetModules();
  output = await import('./output');
  speaker = await import('./speaker');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function open() {
  const p = output.openOutput();
  p.catch(() => undefined);
  await vi.advanceTimersByTimeAsync(6000);
  return p;
}

test('presses share one speaker', async () => {
  expect(await open()).toBe(await open());
  expect(made).toHaveLength(1);
});

test('the press after the mic was used, or the outputs changed, gets a new speaker and closes the old one', async () => {
  await open();
  speaker.micOn(true);
  speaker.micOn(false);
  await open();
  expect(made.map((c) => c.state)).toEqual(['closed', 'running']);
  outputsChange();
  await open();
  expect(made.map((c) => c.state)).toEqual(['closed', 'closed', 'running']);
});

test('sound that starts by itself keeps the speaker it has, since a new one would be refused', async () => {
  await open();
  speaker.micOn(true);
  activation.isActive = false;
  await open();
  expect(made).toHaveLength(1);
});

test('a speaker whose clock stands still is replaced once', async () => {
  dead.add(0);
  expect(await open()).toBe(made[1]);
});

test('when the new one stands still too the press fails, and the next press starts afresh', async () => {
  dead.add(0).add(1);
  await expect(open()).rejects.toThrow('Sound didn’t start');
  expect(await open()).toBe(made[2]);
});
