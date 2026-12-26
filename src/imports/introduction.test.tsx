// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import type { ImportRecord } from '../store/lessonSong';
import { AddLessons } from './AddLessons';
import { connected, letIn, remember } from './link';
import { Setup } from './Setup';
import { whereToImport } from './where';

vi.mock('../ui/exit', () => ({ ExitGhost: () => null })); // A closing dialog's way out reads the stylesheet, which isn't loaded here.
const list = vi.hoisted(() => ({ kept: [] as ImportRecord[] }));
vi.mock('../plan/importList', async (real) => ({ ...(await real<object>()), useImports: () => new Map(list.kept.map((r) => [r.id, r])) }));

const CHROME = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36';
const SAFARI = 'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
const ON = {
  windows: { userAgent: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROME}`, maxTouchPoints: 0 },
  linux: { userAgent: `Mozilla/5.0 (X11; Linux x86_64) ${CHROME}`, maxTouchPoints: 0 },
  chromebook: { userAgent: `Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) ${CHROME}`, maxTouchPoints: 0 },
  macSafari: { userAgent: `${MAC} ${SAFARI}`, maxTouchPoints: 0 },
  ipad: { userAgent: `${MAC} ${SAFARI}`, maxTouchPoints: 5 },
  iphone: { userAgent: `Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) ${SAFARI}`, maxTouchPoints: 5 },
};

const on = (which: keyof typeof ON) => {
  for (const [key, value] of Object.entries(ON[which])) Object.defineProperty(navigator, key, { value, configurable: true });
};
const dialog = () => document.querySelector('[role=dialog]');
const says = () => dialog()?.textContent ?? '';
const button = (name: string) => [...(dialog()?.querySelectorAll('button') ?? [])].find((b) => b.textContent.trim() === name);
const press = (name: string) => act(async () => button(name)?.click());
let shown: ReturnType<typeof mount> | null = null;
const setup = async (open = true) => {
  await act(async () => void (shown = mount(<Setup open={open} onClose={() => {}} />)));
};

beforeEach(() => {
  localStorage.clear();
  list.kept = [];
  on('windows');
  Element.prototype.scrollIntoView = () => {};
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
});
afterEach(() => {
  shown?.unmount();
  shown = null;
  // `link` also keeps what it knows in memory.
  remember({ secret: undefined, introduced: undefined });
  vi.unstubAllGlobals();
});

it('knows where importing can be set up, a phone before its browser', () => {
  expect(Object.values(ON).map(whereToImport)).toEqual(['here', 'here', 'computer', 'browser', 'computer', 'computer']);
});

it('says what comes out, what it takes and what it warns about before any download', async () => {
  await setup();
  for (const words of ['the strumming', 'Arpely Helper, a free app (279 MB)', 'never the video', 'Gemini is free', 'Windows warns']) expect(says()).toContain(words);
  expect(dialog()?.querySelector('a[href="https://github.com/acarsondave/arpely-helper"]')).toBeTruthy();
  expect(says()).not.toContain('Download (');
  await press('Set it up');
  expect(says()).toContain('Download (279 MB)');
  // The button that was pressed is gone, and the keyboard is still in the dialog.
  expect(dialog()?.contains(document.activeElement)).toBe(true);
});

it('comes once, and stays a press away', async () => {
  await setup();
  await press('Set it up');
  shown?.unmount();
  await setup();
  expect(says()).toContain('Get the helper');
  await press('How it works');
  expect(says()).toContain('a free app');
});

it('never comes back for someone already connected', async () => {
  letIn('secret', 'pc');
  expect(connected()).toBe(true);
  await setup();
  expect(says()).toContain('Get the helper');
  expect(button('How it works')).toBeUndefined();
});

it.each(['iphone', 'ipad', 'chromebook'] as const)('sends the owner of a device it can’t run on (%s) to a computer', async (which) => {
  on(which);
  await setup();
  expect(says()).toContain('Set it up on your computer');
  expect(says()).not.toContain('this computer');
  expect(button('Set it up')).toBeUndefined();
});

it('sends Safari on a Mac to another browser, even after the introduction, with the link', async () => {
  on('macSafari');
  remember({ introduced: true });
  list.kept = [{ id: 'a', link: 'https://youtu.be/_BMTs2ybeUE', place: 1, updatedAt: 1 }];
  const writeText = vi.fn(() => Promise.resolve());
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  await setup();
  expect(says()).toContain('Open Arpely in Chrome, Edge or Firefox on this computer');
  await press('Copy my link');
  expect(writeText).toHaveBeenCalledWith('https://youtu.be/_BMTs2ybeUE');
  expect(button('Copied')).toBeTruthy();
});

it('tells only newcomers, as they paste a link, that there is something to install', async () => {
  const how = vi.fn();
  const add = () => act(async () => void (shown = mount(<AddLessons open onClose={() => {}} onAdded={() => {}} onHow={how} />)));
  await add();
  await press('How it works');
  expect(how).toHaveBeenCalledOnce();
  shown?.unmount();
  letIn('secret', 'pc');
  await add();
  expect(button('How it works')).toBeUndefined();
});
