// @vitest-environment happy-dom
import { IDBFactory } from 'fake-indexeddb';
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from '../../app/testDom';
import jolene from '../../plan/fixtures/lessons/jolene.json';
import yo from '../../plan/fixtures/lessons/yo-quisiera.json';
import { songFrom } from '../../plan/reading';
import { rereads } from '../../store/db';
import type { LessonSong } from '../../store/lessonSong';
import { appDb } from '../../store/prefs';
import { songsPage } from '../route';
import { deleteSong, saveSong } from '../saveSong';

let page: ReturnType<typeof mount>;
beforeEach(() => {
  if (!globalThis.indexedDB) vi.stubGlobal('indexedDB', new IDBFactory());
});
afterEach(() => {
  page.unmount();
  vi.restoreAllMocks();
});

const SLOW = 30_000; // Loads the whole songs page, like unread.test.tsx.
const heading = () => page.el.querySelector('[data-card-title]')?.textContent;
const button = (name: string) => [...page.el.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === name);
const press = (name: string) =>
  act(async () => {
    const b = button(name);
    if (!b) throw new Error(`No button ${name}`);
    b.click();
  });
const key = (init: KeyboardEventInit, on: EventTarget = document.body) => act(async () => void on.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })));
const type = (label: string, text: string) =>
  act(async () => {
    const box = page.el.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(box, text);
    box?.dispatchEvent(new Event('input', { bubbles: true }));
  });
const stored = async (id: string) => (await (await appDb()).get('songs', id)) as LessonSong | undefined;

async function open(reading: unknown, change: (l: LessonSong) => LessonSong = (l) => l) {
  const song = change(songFrom(reading, 1));
  await (await appDb()).put('songs', song.id, song);
  await act(async () => rereads.forEach((r) => r()));
  page = mount(songsPage(`?song=${song.id}&edit`).body);
  await vi.waitFor(() => expect(heading()).toBeTruthy());
  return song;
}

it('takes a held Enter as one answer', async () => {
  const song = await open(yo);
  await key({ key: 'Enter' });
  for (let i = 0; i < 5; i++) await key({ key: 'Enter', repeat: true });
  await vi.waitFor(async () => expect((await stored(song.id))?.doubts).toHaveLength(song.doubts.length - 1));
}, SLOW);

it('presses the button in hand on Enter, not the answer', async () => {
  const song = await open(yo, (l) => ({ ...l, doubts: l.doubts.filter((d) => d.about === 'strum') }));
  const hear = button('Hear it');
  await act(async () => void hear?.dispatchEvent(new Event('pointerdown', { bubbles: true })));
  if (hear) await key({ key: 'Enter' }, hear);
  expect(heading()).toBe('Does this strum sound right?');
  expect((await stored(song.id))?.doubts).toHaveLength(1);
}, SLOW);

it('changes a strum in doubt in every part that plays it, and gives them back when narrowed to one', async () => {
  const song = await open(jolene, (l) => ({ ...l, doubts: l.doubts.filter((d) => d.about === 'strum') }));
  await press('Change it');
  await press('down, rest, down, rest, down, up, down, up');
  await vi.waitFor(async () => expect((await stored(song.id))?.doubts).toEqual([]));
  const plays = async () => {
    const l = await stored(song.id);
    return l?.sections.map((p) => l.strums.find((s) => s.id === p.strum)?.slots);
  };
  expect(await plays()).toEqual(['D-D-DUDU', 'D-D-DUDU', 'D-D-DUDU']);
  await press('Intro');
  const [was] = song.strums;
  await vi.waitFor(async () => expect(await plays()).toEqual(['D-D-DUDU', was?.slots, was?.slots]));
  expect((await stored(song.id))?.doubts).toEqual(song.doubts); // The other parts still play it.
}, SLOW);

it('keeps a name being typed when its card closes, and points at a chord it can’t read', async () => {
  const song = await open(jolene);
  await press('Name');
  await type('Song', 'Jolene, slow');
  await press('Close');
  await vi.waitFor(async () => expect((await stored(song.id))?.title).toBe('Jolene, slow'));
  await act(async () => page.el.querySelector<HTMLElement>('[data-chord="p2c2"]')?.click());
  await type('Another chord', 'Gfoo');
  await act(async () => [...page.el.querySelectorAll<HTMLElement>('section[aria-label="Check"] button')].findLast((b) => b.textContent === 'Done')?.click()); // The card's own, not the page's.
  expect(heading()).toContain('C, 1 bar');
  await type('Another chord', 'am7');
  await key({ key: 'Enter' }, page.el.querySelector('input[aria-label="Another chord"]') ?? document.body);
  await vi.waitFor(async () => expect((await stored(song.id))?.sections[1]?.chords[1]?.name).toBe('Am7'));
}, SLOW);

it('stays, and says so, when an answer can’t be kept', async () => {
  const song = await open(jolene);
  const db = await appDb();
  vi.spyOn(db, 'update').mockRejectedValue(new Error('disk full'));
  await key({ key: 'Enter' });
  await press('Done');
  await vi.waitFor(() => expect(button('Leave without it')).toBeTruthy());
  expect(page.el.textContent).toContain('It is lost if you leave now');
  vi.restoreAllMocks();
  await press('Try again');
  await vi.waitFor(async () => expect((await stored(song.id))?.doubts).toHaveLength(song.doubts.length - 1));
}, SLOW);

it('doesn’t bring back a song deleted elsewhere', async () => {
  const song = await open(jolene);
  await (await appDb()).commit([{ store: 'songs', key: song.id }]);
  await key({ key: 'Enter' });
  await vi.waitFor(() => expect(heading()).toBeUndefined());
  expect(page.el.textContent).toContain('This one is not here any more');
  expect(await stored(song.id)).toBeUndefined();
}, SLOW);

it('doesn’t call a song you delete here removed elsewhere', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })); // A phone, where the confirm is inline.
  const song = await open(jolene);
  await press('Delete song');
  await press('Delete');
  await vi.waitFor(async () => expect(await stored(song.id)).toBeUndefined());
  expect(page.el.textContent).not.toContain('This one is not here any more');
  vi.unstubAllGlobals();
}, SLOW);

it('still lets a hand-made song’s draft bring its song back', async () => {
  await open(jolene);
  const { editable } = await import('../mine');
  const { SONGS } = await import('../../plan/songs');
  const [builtIn] = SONGS;
  if (!builtIn) throw new Error('no songs');
  const mine = { ...editable(builtIn), id: 'my-9', updatedAt: 5 };
  await act(async () => saveSong({ ...mine, updatedAt: 6 }, mine));
  expect(await stored('my-9')).toMatchObject({ updatedAt: 6 });
  await act(async () => deleteSong('my-9'));
}, SLOW);

it('moves focus with a part, so the same key moves it on', async () => {
  await open(jolene);
  await press('Order');
  const names = () => [...page.el.querySelectorAll('ol button[aria-label$=" up"]')].map((b) => b.getAttribute('aria-label')?.slice(5, -3));
  expect(names()).toEqual(['Intro', 'Chorus', 'Verse']);
  button('Move Intro down')?.focus();
  await press('Move Intro down');
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Move Intro down');
  await act(async () => (document.activeElement as HTMLElement).click());
  expect(names()).toEqual(['Chorus', 'Verse', 'Intro']);
}, SLOW);

it('keeps a chart out of Songs until it is saved, marks and all', async () => {
  const { useMySongs } = await import('../../plan/savedSongs');
  const { mountHook } = await import('../../app/testDom');
  const song = await open(jolene, (l) => ({ ...l, draft: true }));
  const list = mountHook(useMySongs);
  const listed = () => list.current().songs.some((s) => s.id === song.id);
  expect(listed()).toBe(false);
  await press('Save as it is');
  await vi.waitFor(async () => expect(await stored(song.id)).not.toHaveProperty('draft'));
  await vi.waitFor(() => expect(listed()).toBe(true));
  expect((await stored(song.id))?.doubts).toEqual(song.doubts);
  list.unmount();
}, SLOW);
