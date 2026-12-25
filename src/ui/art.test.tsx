// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { ThemedArt } from './ThemedArt';

// happy-dom loads no CSS, so the waits come from tokens.css on disk (Vitest runs from the repo root, as in MakersMark.test).
const tokens = readFileSync('src/app/tokens.css', 'utf8');
const token = (name: string) => {
  const value = new RegExp(`${name}:\\s*([^;]+);`).exec(tokens)?.[1]?.trim();
  if (!value) throw new Error(`${name} is missing from tokens.css`);
  return value;
};
const ms = (name: string) => parseFloat(token(name)) * (token(name).endsWith('ms') ? 1 : 1000);
const stallMs = ms('--dur-art-stall');

// Fake timers fake performance.now too, so a still landing after the stall can't count as cached.
beforeEach(() => {
  vi.useFakeTimers();
  for (const name of ['--dur-hold-wait', '--dur-art-stall']) document.documentElement.style.setProperty(name, token(name));
});
afterEach(() => vi.useRealTimers());

const still = (el: HTMLElement) => {
  const img = el.querySelector('img');
  if (!img) throw new Error('ThemedArt rendered no img');
  img.decode = () => Promise.resolve();
  return img;
};

// A request that stalls without erroring kept the keys drawn on the still (the tuner's pegs) hidden for as long
// as the browser waited. After --dur-art-stall it settles to 'stalled', and a still that lands later still fades in.
// The same instance can be handed another file (a new headstock), which must stall and land the same way.
it('settles a stalled still, then takes it when it lands, for each file it is given', async () => {
  const { el, render, unmount } = mount(<ThemedArt file="metronome" />);
  for (const file of ['metronome', 'headstock-acoustic']) {
    render(<ThemedArt file={file} />);
    const img = still(el);
    expect(img.dataset.art).toBe('loading');
    act(() => void vi.advanceTimersByTime(stallMs - 100));
    expect(img.dataset.art).toBe('loading');
    act(() => void vi.advanceTimersByTime(200));
    expect(img.dataset.art).toBe('stalled');
    await act(async () => img.dispatchEvent(new Event('load')));
    expect(img.dataset.art).toBe('loaded');
  }
  unmount();
});

// A still the browser already holds reads 'cached' (no fade), and the stall timer never turns it to 'stalled':
// one complete at mount, and one landing inside --dur-hold-wait (a fresh launch's cache hit).
it('keeps a cached still cached past the stall wait', async () => {
  const complete = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'complete');
  const width = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'naturalWidth');
  Object.defineProperty(HTMLImageElement.prototype, 'complete', { configurable: true, get: () => true });
  Object.defineProperty(HTMLImageElement.prototype, 'naturalWidth', { configurable: true, get: () => 600 });
  try {
    const { el, unmount } = mount(<ThemedArt file="metronome" />);
    const img = still(el);
    expect(img.dataset.art).toBe('cached');
    act(() => void vi.advanceTimersByTime(stallMs * 2));
    expect(img.dataset.art).toBe('cached');
    unmount();
  } finally {
    const proto = HTMLImageElement.prototype as unknown as Record<string, unknown>;
    if (complete) Object.defineProperty(proto, 'complete', complete);
    else delete proto.complete;
    if (width) Object.defineProperty(proto, 'naturalWidth', width);
    else delete proto.naturalWidth;
  }

  const { el, unmount } = mount(<ThemedArt file="metronome" />);
  const img = still(el);
  expect(img.dataset.art).toBe('loading');
  // Lands at the last moment of the hold wait: still a cache hit.
  act(() => void vi.advanceTimersByTime(ms('--dur-hold-wait') - 1));
  await act(async () => img.dispatchEvent(new Event('load')));
  expect(img.dataset.art).toBe('cached');
  act(() => void vi.advanceTimersByTime(stallMs * 2));
  expect(img.dataset.art).toBe('cached');
  unmount();
});
