// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

/** An element that plays only if it was loaded in a press, as Safari has it. */
class FakeAudio {
  static made: FakeAudio[] = [];
  allowed = false;
  paused = true;
  ended = false;
  private url = '';
  error: string | null = null;
  volume = 1;
  playbackRate = 1;
  currentTime = 0;
  onended: (() => void) | null = null;
  onpause: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onloadedmetadata: (() => void) | null = null;
  get src() {
    return this.url;
  }
  set src(url: string) {
    this.url = url;
    this.currentTime = 0;
    const bad = failures > 0 && failures--;
    this.error = bad ? 'DECODE' : null;
    queueMicrotask(() => (bad ? this.onerror : this.onloadedmetadata)?.());
  }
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
    this.onpause?.();
  }
  removeAttribute() {
    this.url = '';
  }
}
const activation = { isActive: false };
let moves: boolean;
/** How many loads fail before one works. */
let failures: number;
let files: typeof import('./files');
const browser = (vendor: string, maxTouchPoints: number) => vi.stubGlobal('navigator', { vendor, maxTouchPoints, userActivation: activation });

beforeEach(async () => {
  FakeAudio.made = [];
  activation.isActive = false;
  moves = true;
  failures = 0;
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
  await (await files.openFile(file)).start();
  expect(FakeAudio.made).toHaveLength(made);
});

test('Safari before 16.4, which can’t say it is in a press, readies them in the press too', async () => {
  vi.stubGlobal('navigator', { vendor: 'Apple Computer, Inc.', maxTouchPoints: 0 });
  expect(files.unlockFiles()).toBe(false);
  press();
  expect(files.unlockFiles()).toBe(true);
  await (await files.openFile(file)).start();
});

test('the player gets the whole file, and never has to ask the page for more', async () => {
  press();
  const s = await files.openFile(new Blob(['sound'], { type: 'audio/wav' }));
  expect((s.el as unknown as FakeAudio).src).toBe(`data:audio/wav;base64,${btoa('sound')}`);
});

test('an element is used again once its sound is over', async () => {
  press();
  for (let i = 0; i < 20; i++) {
    const s = await files.openFile(file);
    await s.start();
    s.stop();
    expect(s.over()).toBe(true);
  }
  expect(FakeAudio.made.filter((el) => el.src)).toHaveLength(0);
  expect(FakeAudio.made.length).toBeLessThan(20);
});

test('notes tapped fast over each other all sound', async () => {
  press();
  for (let i = 0; i < 12; i++) await (await files.openFile(file)).start();
});

test('a refused sound, or one whose clock stands still, is reported and says what helps', async () => {
  const refused = expect((await files.openFile(file)).start()).rejects.toThrow('try another browser');
  await vi.advanceTimersByTimeAsync(10);
  await refused;
  press();
  moves = false;
  const still = expect((await files.openFile(file)).start()).rejects.toThrow('try another browser');
  await vi.advanceTimersByTimeAsync(3000);
  await still;
});

test('a stop fades out', async () => {
  press();
  const s = await files.openFile(file);
  await s.start();
  await vi.advanceTimersByTimeAsync(20);
  s.stop(0.08);
  await vi.advanceTimersByTimeAsync(40);
  expect(s.over()).toBe(false);
  expect(s.el.volume).toBeLessThan(0.7);
  await vi.advanceTimersByTimeAsync(60);
  expect(s.over()).toBe(true);
  expect(s.halted()).toBe(false);
});

test('a stop on a hidden page is at once: its timers run once a second, too slow for a fade', async () => {
  press();
  const s = await files.openFile(file);
  await s.start();
  await vi.advanceTimersByTimeAsync(20);
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  s.stop(0.08);
  expect(s.over()).toBe(true);
  vi.restoreAllMocks();
});

test('a stop before the sound can be heard cuts it there', async () => {
  press();
  const early = await files.openFile(file);
  void early.start();
  early.stop(0.08);
  expect(early.over()).toBe(true);
  const s = await files.openFile(file);
  await s.start();
  s.stop(0.08);
  expect(s.over()).toBe(true);
});

test('a pause from the Mac ends the sound, says so, and gives the element back', async () => {
  press();
  const ended = vi.fn();
  const s = await files.openFile(file, ended);
  await s.start();
  s.el.pause();
  expect(s.halted()).toBe(true);
  expect(s.over()).toBe(true);
  expect(ended).toHaveBeenCalledOnce();
  expect(FakeAudio.made.filter((el) => el.src)).toHaveLength(0);
});

test('a file that fails to load is loaded again, and one that never does is reported', async () => {
  press();
  failures = 2;
  await (await files.openFile(file)).start();
  failures = 3;
  await expect(files.openFile(file)).rejects.toThrow('try another browser');
  expect(FakeAudio.made.filter((el) => el.src)).toHaveLength(1);
});

test('a file holds the samples, clipped rather than wrapped', async () => {
  const data = new DataView(await files.wav(new Float32Array([0, 1.5, -1.5])).arrayBuffer());
  expect(data.byteLength).toBe(44 + 6);
  expect(data.getUint32(24, true)).toBe(48_000);
  expect([0, 1, 2].map((i) => data.getInt16(44 + i * 2, true))).toEqual([0, 32_767, -32_767]);
});
