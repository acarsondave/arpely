// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { createGraph } from './graph';

afterEach(() => vi.unstubAllGlobals());

// Opened from a link, Safari left the first resume pending and the tuner stuck on "Allow microphone".
it('asks for audio again on each gesture until it runs, then stops asking', async () => {
  const ctx = { state: 'suspended', sampleRate: 48000, resume: vi.fn(() => new Promise<void>(() => {})), close: vi.fn(async () => {}) };
  vi.stubGlobal('AudioContext', function () { return ctx; });
  const graph = createGraph();
  void graph.resume();
  void graph.resume();
  expect(ctx.resume).toHaveBeenCalledTimes(2);

  ctx.state = 'interrupted';
  dispatchEvent(new Event('keydown'));
  ctx.state = 'suspended';
  dispatchEvent(new Event('click'));
  expect(ctx.resume).toHaveBeenCalledTimes(4);

  ctx.state = 'running';
  dispatchEvent(new Event('click'));
  ctx.state = 'suspended';
  dispatchEvent(new Event('click'));
  expect(ctx.resume).toHaveBeenCalledTimes(4);

  void graph.resume();
  await graph.close();
  dispatchEvent(new Event('click'));
  expect(ctx.resume).toHaveBeenCalledTimes(5);
});
