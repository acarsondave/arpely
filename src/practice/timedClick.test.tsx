// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import type { Task } from '../store/model';
import { Timed } from './Timed';

/** The mic's state, whether the screen asked for it, the click it ran, and the keys it bound. */
const io = vi.hoisted(() => ({ mic: { status: 'off' }, starts: 0, stops: 0, clicking: [] as boolean[], stuck: undefined as ((stuck: boolean) => void) | undefined, keys: {} as Record<string, () => void> }));
vi.mock('../audio/browser', async (orig) => {
  const real = await orig<typeof import('../audio/browser')>();
  real.audioInput.start = () => Promise.resolve(void io.starts++);
  real.audioInput.stop = () => Promise.resolve(void io.stops++);
  return { useInputState: () => io.mic, useInputLevel: () => null, useMicLease: real.useMicLease };
});
vi.mock('../audio/metronome', () => ({
  useMetronome: (on: boolean, _bpm: number, _beats: number, _run: number, _tone: string, alone?: (stuck: boolean) => void) => {
    io.clicking.push(on);
    io.stuck = alone;
    return on ? 0 : null;
  },
}));
vi.mock('../store/prefs', async (orig) => ({ ...(await orig<typeof import('../store/prefs')>()), getPref: () => Promise.resolve(undefined), setPref: () => Promise.resolve() }));
vi.mock('../ui/media', async (orig) => ({ ...(await orig<typeof import('../ui/media')>()), useDesktop: () => false, useDeskStep: () => 0, useShortPhone: () => false, useLowPhone: () => false, useNarrowPhone: () => false }));
vi.mock('../app/shortcuts', () => ({ useShortcuts: (keys: Record<string, () => void>) => void (io.keys = keys) }));

const noop = () => undefined;
const TASK: Task = { id: 't', title: 'Free play', drill: 'none', seconds: 120, note: '' };

async function open(coached = false) {
  const m = mount(<Timed task={TASK} uncounted={false} coached={coached} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />);
  await act(async () => undefined);
  return m;
}
const toggle = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('button[aria-pressed]');

afterEach(() => {
  Object.assign(io, { mic: { status: 'off' }, starts: 0, stops: 0, clicking: [], stuck: undefined, keys: {} });
  document.body.innerHTML = '';
});

it.each(
  ['off', 'starting', 'live', 'denied', 'no-device'].flatMap((status) => [
    [status, false],
    [status, true],
  ] as const),
)('with the mic %s (coached: %s), the toggle and M work the click and never touch the mic', async (status, coached) => {
  io.mic = { status };
  const m = await open(coached);
  expect(toggle(m.el)?.disabled).toBe(false);
  const before = toggle(m.el)?.getAttribute('aria-pressed') === 'true';
  await act(async () => toggle(m.el)?.click());
  expect(toggle(m.el)?.getAttribute('aria-pressed')).toBe(String(!before));
  expect(io.clicking.at(-1)).toBe(!before);
  await act(async () => io.keys.m?.());
  expect(io.clicking.at(-1)).toBe(before);
  expect(m.el.querySelector('[role="alert"]')).toBeNull();
  m.unmount();
  expect([io.starts, io.stops]).toEqual([0, 0]);
});

it('the click holds with the clock', async () => {
  const m = await open();
  if (toggle(m.el)?.getAttribute('aria-pressed') === 'false') await act(async () => io.keys.m?.());
  expect(io.clicking.at(-1)).toBe(true);
  await act(async () => io.keys.Space?.());
  expect(io.clicking.at(-1)).toBe(false);
  await act(async () => io.keys.Space?.());
  expect(io.clicking.at(-1)).toBe(true);
  m.unmount();
});

it('asks for a tap when the browser won’t start the sound, until it does', async () => {
  const m = await open(true);
  await act(async () => io.stuck?.(true));
  expect(m.el.querySelector('[role="alert"]')?.textContent).toBe('Tap anywhere to hear the click.');
  await act(async () => io.stuck?.(false));
  expect(m.el.querySelector('[role="alert"]')).toBeNull();
  m.unmount();
});
