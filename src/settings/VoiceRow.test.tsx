// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { VoiceRow } from './VoiceRow';

const now = vi.hoisted(() => ({ desk: false, inUse: 'v2' as string | null, states: {} as Record<string, object>, choose: (): Promise<void> => Promise.resolve() }));
vi.mock('../audio/coach', () => ({ previewVoice: vi.fn(), sleepCoach: vi.fn(), stopCoach: vi.fn() }));
vi.mock('../ui/media', async (real) => ({ ...(await real<typeof import('../ui/media')>()), useDesktop: () => now.desk }));
// The list's exit reads stylesheet tokens this DOM doesn't load.
vi.mock('../ui/exit', () => ({ ExitGhost: () => null }));
vi.mock('../app/coachVoices', () => ({
  VOICES: [{ id: 'v2', name: 'June', bytes: 1 }, { id: 'v8', name: 'Ivy', bytes: 1 }],
  useVoiceStates: () => now.states,
  useVoiceInUse: () => now.inUse,
  chooseVoice: () => now.choose(),
  mb: String,
}));

let view: ReturnType<typeof mount>;
beforeEach(() => {
  now.desk = false;
  now.inUse = 'v2';
  now.states = { v2: { status: 'app' }, v8: { status: 'none' } };
  view = mount(<VoiceRow />);
});
afterEach(() => view.unmount());
const row = () => view.el.querySelector('button')?.textContent;
const live = () => view.el.querySelector('[aria-live]')?.textContent;
const ivy = (state: object) => {
  now.states = { ...now.states, v8: state };
  view.render(<VoiceRow />);
};
const click = (el: Element | null | undefined) => act(() => (el as HTMLElement).click());
const openList = () => click(view.el.querySelector('button'));
const close = () => click(document.querySelector('[role="dialog"] [aria-label="Close"]'));
const pickIvy = () => click(document.querySelectorAll('[role="dialog"] .row-act')[1]);

it('names the voice in use, and none until the saved ones are read', () => {
  expect(row()).toBe('VoiceJune');
  now.inUse = null;
  view.render(<VoiceRow />);
  expect(row()).toBe('Voice');
});

it('keeps a save in view, and says how it ended, after the list is closed', () => {
  openList();
  pickIvy();
  ivy({ status: 'saving', got: 0, of: 1 });
  close();
  expect(row()).toBe('VoiceSaving Ivy');
  now.inUse = 'v8';
  ivy({ status: 'saved' });
  expect(row()).toBe('VoiceIvy');
  expect(live()).toBe('Ivy is the coach’s voice');
});

it('shows a save that failed after the list closed, until the list is seen again', () => {
  openList();
  pickIvy();
  ivy({ status: 'saving', got: 0, of: 1 });
  close();
  ivy({ status: 'error', why: 'offline' });
  expect(row()).toBe('VoiceCouldn’t save Ivy');
  expect(live()).toBe('Couldn’t save Ivy: offline');
  openList();
  close();
  expect(row()).toBe('VoiceJune');
});

it('shows a retry that fails after a press outside closed the desktop list', () => {
  now.desk = true;
  ivy({ status: 'error', why: 'offline' });
  openList();
  pickIvy();
  ivy({ status: 'saving', got: 0, of: 1 });
  act(() => void document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })));
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  ivy({ status: 'error', why: 'offline' });
  expect(row()).toBe('VoiceCouldn’t save Ivy');
});

it('shows how a save ends that was already running when Settings opened', () => {
  view.unmount();
  now.states = { v2: { status: 'app' }, v8: { status: 'saving', got: 0, of: 1 } };
  view = mount(<VoiceRow />);
  ivy({ status: 'error', why: 'offline' });
  expect(row()).toBe('VoiceCouldn’t save Ivy');
});

it('says so on the page when the choice can’t be stored after the list closed', async () => {
  let fail: (err: Error) => void = () => undefined;
  now.choose = () => new Promise((_, reject) => (fail = reject));
  openList();
  pickIvy();
  close();
  expect(view.el.querySelector('[role="alert"]')).toBeNull();
  await act(async () => fail(new Error('no room')));
  expect(view.el.querySelector('[role="alert"]')?.textContent).toBeTruthy();
});
