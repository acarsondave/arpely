// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => vi.unstubAllGlobals());

it('starts the audio at the end of a tap when the browser leaves the ask from its start unanswered, as iPhones do', async () => {
  let event = '';
  const made: { state: string }[] = [];
  vi.stubGlobal('AudioContext', class {
    state = 'suspended';
    onstatechange: (() => void) | null = null;
    constructor() {
      made.push(this);
    }
    resume() {
      if (event !== 'click') return new Promise(() => undefined);
      this.state = 'running';
      this.onstatechange?.();
      return Promise.resolve();
    }
  });
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.resetModules();
  await import('./coach');
  for (event of ['pointerdown', 'pointerup', 'touchend', 'click']) window.dispatchEvent(new Event(event));
  expect(made.map((c) => c.state)).toEqual(['running']);
});
