// @vitest-environment happy-dom
import { act, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { previewVoice, sleepCoach } from '../audio/coach';
import { VoicePicker } from './VoicePicker';

const { chooseVoice, removeVoice, now } = vi.hoisted(() => ({
  chooseVoice: vi.fn(() => Promise.resolve()),
  removeVoice: vi.fn(() => Promise.resolve()),
  now: { inUse: 'v2', states: {} as Record<string, object> },
}));
vi.mock('../audio/coach', () => ({ previewVoice: vi.fn(), sleepCoach: vi.fn(), stopCoach: vi.fn() }));
vi.mock('../app/coachVoices', () => ({
  VOICES: [{ id: 'v2', name: 'June', bytes: 1 }, { id: 'v8', name: 'Ivy', bytes: 1 }, { id: 'v10', name: 'Owen', bytes: 1 }, { id: 'v12', name: 'Nora', bytes: 1 }],
  useVoiceInUse: () => now.inUse,
  useVoiceStates: () => now.states,
  sampleDir: () => '',
  chooseVoice,
  removeVoice,
  mb: String,
}));

/** The list as the Voice row holds it. */
function List() {
  const [asked, setAsked] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  return <VoicePicker desk={false} asked={asked} setAsked={setAsked} note={note} setNote={setNote} />;
}
/** A voice's own button, which picks it. */
const pick = (row: number) => act(() => view.el.querySelectorAll('li')[row]?.querySelector<HTMLButtonElement>('.row-act')?.click());

let view: ReturnType<typeof mount>;
beforeEach(() => {
  vi.useFakeTimers();
  removeVoice.mockClear();
  chooseVoice.mockClear();
  now.inUse = 'v2';
  now.states = { v2: { status: 'app' }, v8: { status: 'saved' }, v10: { status: 'none' } };
  view = mount(<List />);
});
afterEach(() => {
  view.unmount();
  vi.useRealTimers();
});
const button = (label: string) => view.el.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
const live = () => view.el.querySelector('[aria-live]')?.textContent;
/** Moves a voice to a new state and redraws, as the store would. */
const set = (id: string, state: object) => {
  now.states = { ...now.states, [id]: state };
  view.render(<List />);
};
/** Taps a button at `at` ms on the event clock, which the double-tap guard reads. */
const tap = (target: string | Element | null | undefined, at: number) =>
  act(() => {
    const e = new MouseEvent('click', { bubbles: true });
    Object.defineProperty(e, 'timeStamp', { value: at });
    (typeof target === 'string' ? button(target) : target)?.dispatchEvent(e);
  });

it('says why a sample gave no sound, until the next one', () => {
  tap('Hear June', 1000);
  act(() => vi.mocked(previewVoice).mock.lastCall?.[3](new Error('Try another browser.')));
  expect(view.el.querySelector('[role="alert"]')?.textContent).toBe('Try another browser.');
  expect(button('Hear June')).not.toBeNull();
  tap('Hear June', 2000);
  expect(view.el.querySelector('[role="alert"]')).toBeNull();
});

describe('removing a voice', () => {
  it('asks once, ignores a double tap, then removes on the second tap', () => {
    tap('Remove Ivy', 1000);
    expect(live()).toBe('Tap Remove again to remove Ivy');
    tap('Confirm: remove Ivy', 1200);
    expect(removeVoice).not.toHaveBeenCalled();
    tap('Confirm: remove Ivy', 1400);
    expect(removeVoice).toHaveBeenCalledExactlyOnceWith('v8');
  });

  it('doesn’t save the voice again when a double tap on Remove ends on its name', () => {
    const name = () => view.el.querySelectorAll('li')[1]?.querySelector('.row-act');
    tap('Remove Ivy', 1000);
    tap('Confirm: remove Ivy', 1400);
    tap(name(), 1550);
    expect(chooseVoice).not.toHaveBeenCalled();
    tap(name(), 2000);
    expect(chooseVoice).toHaveBeenCalledExactlyOnceWith('v8');
  });

  it('puts the bin back, and says nothing, when the second tap never comes', () => {
    pick(0); // June, already in use.
    expect(live()).toBe('June is the coach’s voice');
    tap('Remove Ivy', 1000);
    act(() => void vi.advanceTimersByTime(3000));
    expect(button('Remove Ivy')).not.toBeNull();
    expect(live()).toBe('');
    expect(removeVoice).not.toHaveBeenCalled();
  });

  it('says how another voice’s save ended, even when it ends while the confirm waits', () => {
    set('v10', { status: 'saving', got: 0, of: 1 });
    pick(2);
    expect(live()).toBe('Saving Owen');
    tap('Remove Ivy', 1000);
    set('v10', { status: 'error', why: 'offline' });
    expect(live()).toBe('Tap Remove again to remove Ivy');
    act(() => void vi.advanceTimersByTime(3000));
    expect(live()).toBe('Couldn’t save Owen: offline');
  });

  it('still says it after a second Remove, or when the save ends after the confirm lapsed', () => {
    set('v10', { status: 'saving', got: 0, of: 1 });
    pick(2);
    tap('Remove Ivy', 1000);
    act(() => void vi.advanceTimersByTime(3000));
    expect(live()).toBe('Saving Owen');
    set('v12', { status: 'saved' });
    tap('Remove Ivy', 5000);
    now.inUse = 'v10';
    set('v10', { status: 'saved' });
    tap('Remove Nora', 6000);
    act(() => void vi.advanceTimersByTime(3000));
    expect(live()).toBe('Owen is the coach’s voice');
  });

  it.each([['Owen', 'v10', 2], ['Ivy', 'v8', 1]])('says %s is saving when an earlier removal of Ivy finishes late', async (name, id, row) => {
    let gone = () => {};
    removeVoice.mockImplementationOnce(() => new Promise<void>((r) => (gone = r)));
    tap('Remove Ivy', 1000);
    tap('Confirm: remove Ivy', 1400);
    set(id, { status: 'saving', got: 0, of: 1 });
    pick(row);
    await act(async () => gone());
    expect(live()).toBe(`Saving ${name}`);
  });

  it('says removed once the chosen voice’s files are gone, not that it’s still the coach’s', async () => {
    now.inUse = 'v8';
    let gone = () => {};
    removeVoice.mockImplementationOnce(() => new Promise<void>((r) => (gone = r)));
    tap('Remove Ivy', 1000);
    tap('Confirm: remove Ivy', 1400);
    now.inUse = 'v2'; // Sessions move to the app's voice as the files go.
    set('v8', { status: 'none' });
    expect(live()).toBe('');
    await act(async () => gone());
    expect(live()).toBe('Ivy removed');
  });
});

it('stops the sample when the list closes, and leaves audio alone when none is playing', () => {
  view.render(null);
  expect(sleepCoach).not.toHaveBeenCalled();
  view.render(<List />);
  tap('Hear Ivy', 1000);
  view.render(null);
  expect(sleepCoach).toHaveBeenCalledOnce();
});
