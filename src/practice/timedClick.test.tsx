// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import type { Task } from '../store/model';
import { READ_TIMEOUT_MS } from './metronome';
import { Timed } from './Timed';

/** The mic's state, what the screen asked of it, the click it ran, and the keys it bound. */
const io = vi.hoisted(() => ({ mic: { status: 'off' } as { status: string; reason?: string }, starts: 0, stops: 0, device: undefined as string | undefined, saved: () => Promise.resolve(undefined as string | undefined), clicking: [] as boolean[], keys: {} as Record<string, () => void> }));
// The real lease over a scripted input, so leaving the screen is checked against what the app runs.
vi.mock('../audio/browser', async (orig) => {
  const real = await orig<typeof import('../audio/browser')>();
  real.audioInput.getState = () => io.mic as ReturnType<typeof real.audioInput.getState>;
  real.audioInput.start = (id?: string) => Promise.resolve(void (io.starts++, (io.device = id)));
  real.audioInput.stop = () => Promise.resolve(void io.stops++);
  return { useInputState: () => io.mic, useInputLevel: () => null, useMicLease: real.useMicLease };
});
vi.mock('../audio/metronome', () => ({
  useMetronome: (on: boolean) => {
    io.clicking.push(on);
    return on ? 0 : null;
  },
}));
vi.mock('../store/prefs', async (orig) => ({
  ...(await orig<typeof import('../store/prefs')>()),
  getPref: (k: string) => (k === 'inputDeviceId' ? io.saved() : Promise.resolve(undefined)),
  setPref: () => Promise.resolve(),
}));
vi.mock('../ui/media', async (orig) => ({ ...(await orig<typeof import('../ui/media')>()), useDesktop: () => false, useDeskStep: () => 0, useShortPhone: () => false, useLowPhone: () => false, useNarrowPhone: () => false }));
vi.mock('../app/shortcuts', () => ({ useShortcuts: (keys: Record<string, () => void>) => void (io.keys = keys) }));

const noop = () => undefined;
const TASK: Task = { id: 't', title: 'Free play', drill: 'none', seconds: 120, note: '' };

async function open() {
  const m = mount(<Timed task={TASK} uncounted={false} coached={false} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />);
  await act(async () => undefined);
  return m;
}
const toggle = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('button[aria-pressed]');

afterEach(() => {
  io.mic = { status: 'off' };
  io.starts = 0;
  io.stops = 0;
  io.device = undefined;
  io.saved = () => Promise.resolve(undefined);
  io.clicking = [];
  io.keys = {};
  document.body.innerHTML = '';
});

it('with the mic off, the click toggle opens it rather than sitting disabled', async () => {
  const m = await open();
  const button = toggle(m.el);
  expect(button?.disabled).toBe(false);
  // No reason shown before the click is asked for: a timer has no other use for the mic.
  expect(m.el.querySelector('[role="alert"]')).toBeNull();
  await act(async () => button?.click());
  expect(io.starts).toBe(1);
  m.unmount();
});

it('M opens the mic too, and once live the click sounds', async () => {
  const m = await open();
  await act(async () => io.keys.m?.());
  expect(io.starts).toBe(1);
  io.mic = { status: 'live' };
  m.render(<Timed task={TASK} uncounted={false} coached={false} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />);
  await act(async () => undefined);
  expect(io.clicking.at(-1)).toBe(true);
  expect(toggle(m.el)?.getAttribute('aria-pressed')).toBe('true');
  // Live, M toggles the click itself.
  await act(async () => io.keys.m?.());
  expect(io.clicking.at(-1)).toBe(false);
  expect(io.starts).toBe(1);
  m.unmount();
});

it('says why when the mic was asked for and refused, and leaves the click off', async () => {
  const m = await open();
  await act(async () => toggle(m.el)?.click());
  io.mic = { status: 'denied' };
  m.render(<Timed task={TASK} uncounted={false} coached={false} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />);
  await act(async () => undefined);
  expect(m.el.querySelector('[role="alert"]')?.textContent).toBeTruthy();
  expect(io.clicking.every((on) => !on)).toBe(true);
  expect(toggle(m.el)?.getAttribute('aria-pressed')).toBe('false');
  m.unmount();
});

it('while the mic opens a second tap starts no second open', async () => {
  const m = await open();
  await act(async () => toggle(m.el)?.click());
  io.mic = { status: 'starting' };
  m.render(<Timed task={TASK} uncounted={false} coached={false} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />);
  await act(async () => undefined);
  expect(toggle(m.el)?.disabled).toBe(true);
  expect(io.keys.m).toBeUndefined();
  expect(io.starts).toBe(1);
  m.unmount();
});

it('in a coached session the timer leaves the mic to the session', async () => {
  const m = mount(<Timed task={TASK} uncounted={false} coached onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />);
  await act(async () => undefined);
  expect(toggle(m.el)?.disabled).toBe(true);
  m.unmount();
});

it('a mic that drops and comes back does not switch back on a click the player turned off', async () => {
  const m = await open();
  await act(async () => toggle(m.el)?.click());
  const rerender = async (status: string) => {
    io.mic = { status };
    m.render(<Timed task={TASK} uncounted={false} coached={false} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />);
    await act(async () => undefined);
  };
  await rerender('live');
  expect(toggle(m.el)?.getAttribute('aria-pressed')).toBe('true');
  await act(async () => io.keys.m?.());
  expect(toggle(m.el)?.getAttribute('aria-pressed')).toBe('false');
  await rerender('off');
  await rerender('live');
  expect(toggle(m.el)?.getAttribute('aria-pressed')).toBe('false');
  expect(io.clicking.at(-1)).toBe(false);
  m.unmount();
});

it('leaving a timer that opened the mic itself closes it', async () => {
  const m = await open();
  await act(async () => toggle(m.el)?.click());
  expect(io.starts).toBe(1);
  m.unmount();
  expect(io.stops).toBe(1);
});

it('waits for the saved input before a tap can open the mic, then opens that one', async () => {
  let answer: (id: string) => void = noop;
  io.saved = () => new Promise((r) => (answer = r));
  const m = await open();
  // Disabled for the read (a frame or two), not held: iOS only opens a new audio graph inside the tap.
  expect(toggle(m.el)?.disabled).toBe(true);
  expect(io.keys.m).toBeUndefined();
  await act(async () => answer('usb-mic'));
  await act(async () => toggle(m.el)?.click());
  expect(io.device).toBe('usb-mic');
  m.unmount();
});

it('an unreadable saved input still lets a tap open the default one', async () => {
  io.saved = () => Promise.reject(new Error('storage blocked'));
  const err = vi.spyOn(console, 'error').mockImplementation(noop);
  const m = await open();
  await act(async () => toggle(m.el)?.click());
  expect(io.starts).toBe(1);
  expect(io.device).toBeUndefined();
  expect(err).toHaveBeenCalled();
  err.mockRestore();
  m.unmount();
});

it('a saved-input read that never answers gives way to the default after the timeout', async () => {
  vi.useFakeTimers();
  io.saved = () => new Promise(noop);
  const err = vi.spyOn(console, 'error').mockImplementation(noop);
  try {
    const m = await open();
    expect(toggle(m.el)?.disabled).toBe(true);
    await act(async () => void vi.advanceTimersByTime(READ_TIMEOUT_MS));
    expect(toggle(m.el)?.disabled).toBe(false);
    await act(async () => toggle(m.el)?.click());
    expect(io.starts).toBe(1);
    expect(io.device).toBeUndefined();
    expect(err).toHaveBeenCalled();
    m.unmount();
  } finally {
    err.mockRestore();
    vi.useRealTimers();
  }
});

it.each([
  ['a mic that was already live', false],
  ['a coached session', true],
])('leaving the timer leaves %s running, click on or off', async (_, coached) => {
  io.mic = { status: 'live' };
  const m = mount(<Timed task={TASK} uncounted={false} coached={coached} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />);
  await act(async () => undefined);
  // Live already, the toggle switches the click itself and opens nothing.
  await act(async () => toggle(m.el)?.click());
  m.unmount();
  expect(io.starts).toBe(0);
  expect(io.stops).toBe(0);
});

it('a fresh tap after the mic drops switches the click on again', async () => {
  const m = await open();
  const rerender = async (status: string) => {
    io.mic = { status };
    m.render(<Timed task={TASK} uncounted={false} coached={false} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />);
    await act(async () => undefined);
  };
  await act(async () => toggle(m.el)?.click());
  await rerender('live');
  await act(async () => io.keys.m?.());
  await rerender('off');
  await act(async () => toggle(m.el)?.click());
  await rerender('live');
  expect(toggle(m.el)?.getAttribute('aria-pressed')).toBe('true');
  m.unmount();
});
