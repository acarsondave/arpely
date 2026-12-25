// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import type { UserRiff } from '../store/db';
import { riffRecord } from './draft';
import { toAscii, type Mark, type Note } from './model';

const saveRiff = vi.hoisted(() => vi.fn<(r: UserRiff) => Promise<void>>(() => Promise.resolve()));
vi.mock('./mine', () => ({ saveRiff }));
vi.mock('../audio/tones', () => ({ playNotes: () => Promise.resolve({ stop: () => undefined }) }));
const { RiffEditor } = await import('./Editor');

const SONG = { id: 't', title: 'T', barSeconds: 2, bar: 8, beats: 4 };
const onD = (body: string) => ['e', 'B', 'G', 'D', 'A', 'E'].map((s) => `${s}|${s === 'D' ? body : body.replace(/[^|]/g, '-')}`).join('\n');
const saved = (notes: Note[], marks?: Mark[]) => riffRecord({ name: 'T', bpm: 120, notes, marks, bar: 8, slots: 8, songId: 't' }, undefined, 1);
const EIGHTHS = [5, 7, 5, 7, 5, 7, 5, 7].map((f, t) => ({ s: 3, f, t }));

let close = () => {};
beforeEach(() => saveRiff.mockClear());
afterEach(() => close());

/** The editor, worked the way a player does. */
function open(riff?: UserRiff) {
  const { el, unmount } = mount(<RiffEditor saved={riff} start="paste" song={SONG} />);
  close = unmount;
  const press = (name: string) =>
    act(async () => {
      // A desktop button's text ends with its shortcut.
      const b = [...el.querySelectorAll<HTMLElement>('button, [role=radio]')].find((x) => (x.getAttribute('aria-label') ?? x.textContent)?.replace('⌘S', '') === name);
      if (!b) throw new Error(`No "${name}" button`);
      b.click();
      await Promise.resolve();
    });
  const box = () => el.querySelector<HTMLTextAreaElement>('textarea');
  const type = (text: string) =>
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(box(), text);
      box()?.dispatchEvent(new Event('input', { bubbles: true }));
    });
  return { press, type, text: () => box()?.value, alert: () => el.querySelector('[role=alert]')?.textContent ?? null };
}

it('keeps a note tapped into a bar where every note is joined to the next', async () => {
  const e = open(saved(EIGHTHS, EIGHTHS.map(({ s, t }, i) => ({ s, t, k: i % 2 ? 'p' : 'h' }))));
  await e.press('Tap notes');
  await e.press('E string, fret 3');
  await e.press('Paste tab');
  expect(e.alert()).toBeNull();
  await e.press('Tap notes');
  await e.press('Save tab');
  expect(saveRiff.mock.lastCall?.[0]).toMatchObject({ bar: 8, slots: 16 });
  expect(saveRiff.mock.lastCall?.[0].notes).toHaveLength(9);
});

it('keeps the tapped notes when the tab written from them can’t be read back', async () => {
  // Only a record from outside the editor holds a fret this high.
  const e = open(saved([{ s: 3, f: 26, t: 0 }]));
  await e.press('Tap notes');
  await e.press('E string, fret 3');
  await e.press('Paste tab');
  expect(e.alert()).toContain('past the 24th');
  await e.press('Tap notes');
  await e.press('Save tab');
  expect(saveRiff.mock.lastCall?.[0].notes).toHaveLength(2);
});

const BAD = onD('-5-7-q-7-5-7-5-7-|');

it.each([
  ['a new tab', undefined],
  ['a saved tab', saved(EIGHTHS)],
])('leaves unfinished text in %s alone when nothing changes in Tap, and warns before closing on it', async (_, riff) => {
  const e = open(riff);
  e.type(BAD);
  await e.press('Tap notes');
  await e.press('Paste tab');
  expect(e.text()).toBe(BAD);
  // Neither moves a note, though both leave a step to undo.
  await e.press('Tap notes');
  await e.press('Skip');
  await e.press('Paste tab');
  expect(e.text()).toBe(BAD);
  await e.press('Close');
  expect(e.alert()).toContain('Close without saving?');
});

it('writes the text again once a note changes in Tap', async () => {
  const e = open(saved(EIGHTHS));
  await e.press('Tap notes');
  await e.press('E string, fret 3');
  await e.press('Paste tab');
  const notes = [...EIGHTHS, { s: 5, f: 3, t: 8 }];
  expect(e.text()).toBe(toAscii({ name: '', bpm: 80, bar: 8, slots: 16, notes }).join('\n'));
});
