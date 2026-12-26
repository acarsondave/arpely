// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import type { ImportRecord } from '../store/lessonSong';
import { remember } from './link';
import { Setup } from './Setup';
import { button, dialog, link, ON, on, press, says, words } from './testWayIn';
import { whereToImport } from './where';

vi.mock('../ui/exit', () => ({ ExitGhost: () => null })); // A closing dialog's way out reads the stylesheet, which isn't loaded here.
const list = vi.hoisted(() => ({ kept: [] as ImportRecord[] }));
vi.mock('../plan/importList', async (real) => ({ ...(await real<object>()), useImports: () => new Map(list.kept.map((r) => [r.id, r])) }));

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
  remember({ secret: undefined, introduced: undefined, port: undefined, pairing: undefined });
  vi.unstubAllGlobals();
});

it('knows where importing can be set up, a phone before its browser', () => {
  expect(Object.values(ON).map(whereToImport)).toEqual(['here', 'here', 'here', 'computer', 'browser', 'computer', 'computer']);
});

it('shows a lesson becoming a song, and says little more than what is downloaded', async () => {
  await setup();
  expect(dialog()?.querySelector('[role=img][aria-label*="turns it into a song"]')).toBeTruthy();
  for (const said of ['A free app for your computer', 'Needs an AI, one is free', 'Download (279 MB)']) expect(says()).toContain(said);
  expect(words()).toBeLessThanOrEqual(25);
});

it('plays the picture again when asked', async () => {
  await setup();
  const before = dialog()?.querySelector('[role=img]');
  await act(async () => dialog()?.querySelector<HTMLElement>('[aria-label="Play again"]')?.click());
  expect(dialog()?.querySelector('[role=img]')).not.toBe(before);
});

it('asks nothing of the computer before a press', async () => {
  const asked = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')));
  vi.stubGlobal('fetch', asked);
  await setup();
  expect(asked).not.toHaveBeenCalled();
  await press('I already have it');
  expect(asked).toHaveBeenCalled();
  // Pressed by mistake, there is still a way to get it.
  expect(link()?.textContent).toBe('Download it');
});

it('asks which chip a Mac has when its browser doesn’t say', async () => {
  on('mac');
  await setup();
  expect(link()).toBeNull();
  expect(words()).toBeLessThanOrEqual(27);
  await press('Download (410 or 447 MB)');
  expect([...(dialog()?.querySelectorAll('a[download]') ?? [])].map((a) => a.textContent)).toEqual(['Apple chip (410 MB)', 'Intel chip (447 MB)']);
});

it.each(['iphone', 'ipad', 'chromebook'] as const)('sends the owner of a device it can’t run on (%s) to a computer', async (which) => {
  on(which);
  await setup();
  for (const said of ['Your computer does the work', 'Sign in, then open Arpely there', 'a free app and an AI']) expect(says()).toContain(said);
    expect(link()).toBeNull();
});

it('sends Safari on a Mac to another browser, even after the introduction, with the link', async () => {
  on('macSafari');
  remember({ introduced: true });
  list.kept = [{ id: 'a', link: 'https://youtu.be/_BMTs2ybeUE', place: 1, updatedAt: 1 }];
  const writeText = vi.fn(() => Promise.resolve());
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  await setup();
  expect(says()).toContain('Open Arpely in Chrome, Edge or Firefox');
  await press('Copy my link');
  expect(writeText).toHaveBeenCalledWith('https://youtu.be/_BMTs2ybeUE');
  expect(button('Copied')).toBeTruthy();
});
