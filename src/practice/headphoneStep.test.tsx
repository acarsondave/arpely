// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { HeadphoneStep } from './HeadphoneStep';

type On = { click: (n: number) => void; done: (delay: number | null) => void };
const io = vi.hoisted(() => ({ on: undefined as On | undefined, runs: 0, kept: vi.fn<(pair: string, delay: number | null) => Promise<void>>(() => Promise.resolve()) }));
vi.mock('../audio/browser', () => ({ audioInput: { clock: {} } }));
vi.mock('../audio/hearDelay', () => ({
  hearDelay: (_graph: unknown, _mic: unknown, on: On) => {
    io.on = on;
    io.runs++;
    return () => void (io.on = undefined);
  },
}));
vi.mock('../audio/headphonePair', () => ({ usePairInUse: () => 'Buds|Built-in Microphone', keepDelay: io.kept }));
vi.mock('../app/shortcuts', () => ({ useShortcuts: () => undefined }));

const done = vi.fn();
let view: ReturnType<typeof mount>;
const press = (name: string) => act(() => [...view.el.querySelectorAll('button')].find((b) => b.textContent?.includes(name))?.click());
const said = () => view.el.querySelector('[role="status"]')?.textContent;

beforeEach(() => {
  vi.useFakeTimers();
  io.runs = 0;
  view = mount(<HeadphoneStep onDone={done} onClose={() => undefined} />);
});
afterEach(() => {
  view.unmount();
  vi.useRealTimers();
  done.mockClear();
  io.kept.mockClear();
});

it('keeps the delay it hears and goes on to the drill by itself, once', () => {
  expect(said()).toBe('Hold one side to the mic.');
  act(() => io.on?.done(0.2));
  expect(io.kept).toHaveBeenCalledExactlyOnceWith('Buds|Built-in Microphone', 0.2);
  expect([said(), done.mock.calls.length]).toEqual(['All set.', 0]);
  act(() => void vi.advanceTimersByTime(5000));
  expect(done).toHaveBeenCalledOnce();
});

it('keeps nothing when it hears nothing, and can try again', () => {
  act(() => io.on?.done(null));
  expect(said()).toBe('Didn’t hear the click.');
  expect(io.kept).not.toHaveBeenCalled();
  press('Try again');
  expect([said(), io.runs]).toEqual(['Hold one side to the mic.', 2]);
});

it('remembers a skip, so the pair isn’t asked about again', () => {
  press('Skip');
  expect(io.kept).toHaveBeenCalledExactlyOnceWith('Buds|Built-in Microphone', null);
  expect(done).toHaveBeenCalledOnce();
});
