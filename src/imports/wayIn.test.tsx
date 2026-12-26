// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { AddLessons } from './AddLessons';
import { ChangeAi } from './ChangeAi';
import { askNow } from './helper';
import { connected, letIn, remember } from './link';
import { Setup } from './Setup';
import { dialog, download, on, says } from './testWayIn';
import { stageOf } from './way';

vi.mock('../plan/importList', async (real) => ({ ...(await real<object>()), useImports: () => new Map() }));
vi.mock('../ui/exit', () => ({ ExitGhost: () => null })); // A closing dialog's way out reads the stylesheet, which isn't loaded here.

let shown: ReturnType<typeof mount> | null = null;
const setup = async (open = true) => {
  await act(async () => void (shown = mount(<Setup open={open} onClose={() => {}} />)));
};

beforeEach(() => {
  localStorage.clear();
  on('windows');
  Element.prototype.scrollIntoView = () => {};
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
});
afterEach(() => {
  shown?.unmount();
  shown = null;
  // `link` also keeps what it knows in memory.
  remember({ secret: undefined, introduced: undefined, port: undefined, pairing: undefined });
  vi.unstubAllGlobals();
});

it('goes on to the warning the download brings, and starts there on the next visit', async () => {
  await setup();
  await download();
  for (const said of ['Open the helper', 'Press More info', 'Press Run anyway']) expect(says()).toContain(said);
  // The button that was pressed is gone, and the keyboard is still in the dialog.
  expect(dialog()?.contains(document.activeElement)).toBe(true);
  shown?.unmount();
  await setup();
  expect(says()).toContain('Press Run anyway');
  expect(dialog()?.querySelector('[role=img]')).toBeNull();
});

const NEWER = ['Open the zip, drag to Applications', 'Open it, press Done. Not Move to Trash.', 'In System Settings, Open Anyway', 'Open Anyway again'];
it.each([
  ['15.8.3', NEWER],
  [undefined, NEWER],
  ['14.7', ['Open the zip', 'Drag to Applications', 'Control-click it, press Open', 'Press Open']],
])('says what a Mac on macOS %s asks', async (platformVersion, steps) => {
  on('mac');
  Object.defineProperty(navigator, 'userAgentData', { value: { getHighEntropyValues: async () => ({ architecture: 'arm', platformVersion }) }, configurable: true });
  try {
    await setup();
    await download();
    const said = [...(dialog()?.querySelectorAll('li') ?? [])].map((li) => li.lastElementChild?.textContent.replace(/^\d/, '') ?? '');
    expect(said).toHaveLength(steps.length);
    steps.forEach((step, i) => expect(said[i]).toContain(step));
  } finally {
    Reflect.deleteProperty(navigator, 'userAgentData');
  }
});

it('never shows the introduction to someone already connected', async () => {
  letIn('secret', 'pc');
  expect(connected()).toBe(true);
  await setup();
  expect(says()).toContain('Get the helper');
  expect(dialog()?.querySelector('[role=img]')).toBeNull();
});

it('has one thing to do at every point of the way', () => {
  const at = { here: true, ready: false, reach: 'unknown', pairing: 'no', looking: 'no', begun: false, before: false } as const;
  expect(stageOf(at)).toBe('introduction');
  expect(stageOf({ ...at, begun: true })).toBe('open');
  expect(stageOf({ ...at, looking: 'downloaded', reach: 'absent' })).toBe('open');
  expect(stageOf({ ...at, looking: 'installed', pairing: 'waiting' })).toBe('allow');
  expect(stageOf({ ...at, looking: 'installed', pairing: 'refused' })).toBe('stuck');
  expect(stageOf({ ...at, reach: 'blocked' })).toBe('stuck');
  expect(stageOf({ ...at, looking: 'installed', reach: 'old' })).toBe('update');
  // The new one was downloaded: it still has to be opened.
  expect(stageOf({ ...at, looking: 'downloaded', reach: 'old' })).toBe('open');
  expect(stageOf({ ...at, before: true, reach: 'absent' })).toBe('get');
  expect(stageOf({ ...at, ready: true, reach: 'ready' })).toBe('ai');
  expect(stageOf({ ...at, here: false, begun: true, before: true })).toBe('introduction');
});

it('shows a pasted lesson as its picture', async () => {
  await act(async () => void (shown = mount(<AddLessons open onClose={() => {}} onAdded={() => {}} />)));
  expect(says()).toContain('Best with chords on screen');
  const box = dialog()?.querySelector('textarea');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(box, 'https://youtu.be/_BMTs2ybeUE');
    box?.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(dialog()?.querySelector('img[src*="_BMTs2ybeUE"]')).toBeTruthy();
  expect(says()).not.toContain('Best with chords on screen');
});

it('says what an AI gets and costs before anything is sent to it', async () => {
  const asked: string[] = [];
  const choices = ['chatgpt', 'claude', 'gemini', 'openai-key'].map((choice) => ({ choice, tested: false }));
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    asked.push(`${init.method} ${url}`);
    const hello = { app: 'arpely-helper', version: '0.1.0', api: 1, needsApi: 1, computer: { id: 'pc', name: 'PC' }, paired: false };
    return Promise.resolve(new Response(JSON.stringify(url.endsWith('hello') ? hello : choices)));
  });
  remember({ port: 47631, secret: 'secret' });
  // It answers again: an earlier test left it counted as closed.
  await act(askNow);
  await act(async () => void (shown = mount(<ChangeAi open onClose={() => {}} />)));
  for (const said of ['words and pictures, never the video', 'Free', 'Paid plan', 'A few cents a lesson', 'AI reading is in beta']) expect(says()).toContain(said);
  await act(async () => dialog()?.querySelector<HTMLElement>('[role=radio]')?.click());
  expect(says()).toContain('Google may use what it gets');
  expect(asked.filter((a) => a.startsWith('POST'))).toEqual([]);
});
