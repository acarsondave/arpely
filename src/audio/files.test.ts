// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

/** An element that plays only if it was loaded in a press, as Safari has it. */
class FakeAudio {
  static made: FakeAudio[] = [];
  allowed = false;
  paused = true;
  ended = false;
  src = '';
  volume = 1;
  playbackRate = 1;
  currentTime = 0;
  onended: (() => void) | null = null;
  constructor() {
    FakeAudio.made.push(this);
  }
  load() {
    this.allowed ||= activation.isActive;
  }
  play() {
    if (!this.allowed) return Promise.reject(new Error('NotAllowedError'));
    this.paused = false;
    if (moves) this.currentTime += 0.01;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
  removeAttribute() {
    this.src = '';
  }
}
const activation = { isActive: false };
let moves: boolean;
let files: typeof import('./files');
const browser = (vendor: string, maxTouchPoints: number) => vi.stubGlobal('navigator', { vendor, maxTouchPoints, userActivation: activation });

beforeEach(async () => {
  FakeAudio.made = [];
  activation.isActive = false;
  moves = true;
  vi.useFakeTimers({ toFake: ['setTimeout', 'performance'] });
  vi.stubGlobal('Audio', FakeAudio);
  browser('Apple Computer, Inc.', 0);
  vi.resetModules();
  files = await import('./files');
});
afterEach(() => {
  for (const type of ['pointerdown', 'pointerup', 'click', 'keydown']) removeEventListener(type, files.unlockFiles, true);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
function press() {
  activation.isActive = true;
  dispatchEvent(new Event('pointerdown'));
  activation.isActive = false;
}
const file = new Blob([]);

test('only Safari on a Mac plays files: iPhones, iPads and other browsers keep their context', () => {
  expect(files.playsFiles()).toBe(true);
  browser('Apple Computer, Inc.', 5);
  expect(files.playsFiles()).toBe(false);
  browser('Google Inc.', 0);
  expect(files.playsFiles()).toBe(false);
});

test('a sound that starts by itself later plays on an element the first press readied', async () => {
  press();
  const made = FakeAudio.made.length;
  await files.openFile(file).start();
  expect(FakeAudio.made).toHaveLength(made);
});

test('an element is used again once its sound is over', async () => {
  press();
  for (let i = 0; i < 20; i++) {
    const s = files.openFile(file);
    await s.start();
    s.stop();
    expect(s.over()).toBe(true);
  }
  expect(FakeAudio.made.filter((el) => el.src)).toHaveLength(0);
  expect(FakeAudio.made.length).toBeLessThan(20);
});

test('notes tapped fast over each other all sound', async () => {
  press();
  for (let i = 0; i < 12; i++) await files.openFile(file).start();
});

test('a refused sound, or one whose clock stands still, is reported and says what helps', async () => {
  const refused = expect(files.openFile(file).start()).rejects.toThrow('try another browser');
  await vi.advanceTimersByTimeAsync(10);
  await refused;
  press();
  moves = false;
  const still = expect(files.openFile(file).start()).rejects.toThrow('try another browser');
  await vi.advanceTimersByTimeAsync(3000);
  await still;
});

test('a stop fades out, and a pause from the Mac is told from one of ours', async () => {
  press();
  const s = files.openFile(file);
  await s.start();
  expect(s.halted()).toBe(false);
  s.el.pause();
  expect(s.halted()).toBe(true);
  void s.el.play();
  s.stop(0.08);
  await vi.advanceTimersByTimeAsync(40);
  expect(s.over()).toBe(false);
  expect(s.el.volume).toBeLessThan(0.7);
  await vi.advanceTimersByTimeAsync(60);
  expect(s.over()).toBe(true);
  expect(s.halted()).toBe(false);
});

test('a file holds the samples, clipped rather than wrapped', async () => {
  const data = new DataView(await files.wav(new Float32Array([0, 1.5, -1.5])).arrayBuffer());
  expect(data.byteLength).toBe(44 + 6);
  expect(data.getUint32(24, true)).toBe(48_000);
  expect([0, 1, 2].map((i) => data.getInt16(44 + i * 2, true))).toEqual([0, 32_767, -32_767]);
});
