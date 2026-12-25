// @vitest-environment happy-dom
import { IDBFactory } from 'fake-indexeddb';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { songById } from '../plan/songs';
import { appDb } from '../store/prefs';
import { rereads } from '../store/db';
import { editable } from './mine';
import { deleteSong, NewerEdit, saveSong } from './saveSong';
import { songsPage } from './route';

let root: Root;
let box: HTMLElement;

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  if (!globalThis.indexedDB) vi.stubGlobal('indexedDB', new IDBFactory());
  box = document.body.appendChild(document.createElement('div'));
  root = createRoot(box);
  for (const id of ['my-1', 'stand-by-me']) await deleteSong(id);
});
afterEach(async () => {
  await act(async () => root.unmount());
  box.remove();
  vi.unstubAllGlobals();
});

const song = (id: string, title: string, updatedAt: number) => {
  const original = songById('stand-by-me');
  if (!original) throw new Error('no such song');
  return { ...editable(original), id, title, updatedAt };
};
const stored = async (id: string) => (await appDb()).get('songs', id);
const button = (name: string) => [...box.querySelectorAll('button')].find((b) => b.textContent === name);
const press = (name: string) => act(async () => button(name)?.click());
const title = () => box.querySelector<HTMLInputElement>('input[aria-label="Song title"]');

/** Another device's edit: account sync writes the store, then has every screen read it again. */
async function syncIn(id: string, name: string, updatedAt: number) {
  await (await appDb()).put('songs', id, song(id, name, updatedAt));
  await act(async () => rereads.forEach((r) => r()));
}

async function open(id: string) {
  await act(async () => rereads.forEach((r) => r()));
  await act(async () => root.render(songsPage(`?song=${id}&edit`).body));
  await vi.waitFor(() => expect(title()).not.toBeNull());
}

async function type(value: string) {
  await act(async () => {
    const input = title();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input?.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

const SLOW = 30_000; // Loads the whole songs page, which passes 5 s on a busy server.

it.each(['my-1', 'stand-by-me'])('asks which to keep when a newer edit of %s syncs in under a draft, and saves the draft once chosen', async (id) => {
  const ahead = Date.now() + 60_000; // The other device's clock runs ahead.
  if (id === 'my-1') await saveSong(song(id, 'Mine', 5));
  await open(id);
  await type('My draft');
  await syncIn(id, 'Theirs', ahead);
  await vi.waitFor(() => expect(box.textContent).toContain('This song has a newer edit'));
  expect(title()?.value).toBe('My draft');
  expect(button('Save')?.disabled).toBe(true);
  await press('Keep draft');
  expect(box.textContent).not.toContain('This song has a newer edit');
  await press('Save');
  await vi.waitFor(async () => expect(await stored(id)).toMatchObject({ title: 'My draft', updatedAt: ahead + 1 }));
  await act(async () => rereads.forEach((r) => r()));
  expect(box.textContent).not.toContain('This song has a newer edit'); // Its own save isn't someone else's.
}, SLOW);

it('shows the newer edit instead when that is chosen, and asks again about the next one', async () => {
  await saveSong(song('my-1', 'Mine', 5));
  await open('my-1');
  await type('My draft');
  await syncIn('my-1', 'Theirs', 5); // Even one saved with exactly the same time.
  await vi.waitFor(() => expect(button('Use newer')).toBeDefined());
  await press('Use newer');
  expect(title()?.value).toBe('Theirs');
  await type('My second draft');
  expect(button('Save')?.disabled).toBe(false);
  await syncIn('my-1', 'Theirs again', 12);
  await vi.waitFor(() => expect(button('Use newer')).toBeDefined());
  expect(await stored('my-1')).toMatchObject({ title: 'Theirs again' });
}, SLOW);

it('just shows the newer edit when nothing has been typed', async () => {
  await saveSong(song('my-1', 'Mine', 5));
  await open('my-1');
  await syncIn('my-1', 'Theirs', 9);
  await vi.waitFor(() => expect(title()?.value).toBe('Theirs'));
  expect(button('Use newer')).toBeUndefined();
}, SLOW);

it('asks on Save when the newer edit is stored but this tab hasn’t caught up with it', async () => {
  await saveSong(song('my-1', 'Mine', 5));
  await open('my-1');
  await type('My draft');
  await (await appDb()).put('songs', 'my-1', song('my-1', 'Theirs', 9));
  await press('Save');
  await vi.waitFor(() => expect(button('Keep draft')).toBeDefined());
  expect(box.textContent).not.toContain('Try again');
  expect(await stored('my-1')).toMatchObject({ title: 'Theirs' });
  await expect(saveSong(song('my-1', 'Late', 10), song('my-1', 'Mine', 5))).rejects.toBeInstanceOf(NewerEdit);
}, SLOW);

it('asks about a readable edit that follows one it can’t read', async () => {
  await saveSong(song('my-1', 'Mine', 5));
  await open('my-1');
  await type('My draft');
  const theirs = song('my-1', 'Theirs', 9);
  const unreadable = { ...theirs, sections: [{ label: '', bars: [{ chord: 'H9' }] }] } as unknown as typeof theirs;
  await (await appDb()).put('songs', 'my-1', unreadable);
  await act(async () => rereads.forEach((r) => r()));
  await vi.waitFor(() => expect(box.textContent).toContain('can’t read'));
  await syncIn('my-1', 'Theirs', 10);
  await vi.waitFor(() => expect(button('Keep draft')).toBeDefined());
  expect(title()?.value).toBe('My draft');
  expect(button('Save')?.disabled).toBe(true);
}, SLOW);

it('won’t delete a newer edit this tab hasn’t shown', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })); // A phone, where the confirm is inline.
  await saveSong(song('my-1', 'Mine', 5));
  await open('my-1');
  await (await appDb()).put('songs', 'my-1', song('my-1', 'Theirs', 9));
  await press('Delete song');
  await press('Delete');
  await vi.waitFor(() => expect(box.textContent).toContain('Check it before deleting'));
  expect(title()?.value).toBe('Theirs');
  expect(await stored('my-1')).toMatchObject({ title: 'Theirs' });
}, SLOW);

it('closes an open delete confirm when a newer edit syncs in behind it', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  await saveSong(song('my-1', 'Mine', 5));
  await open('my-1');
  await press('Delete song');
  expect(button('Delete')).toBeDefined();
  await syncIn('my-1', 'Theirs', 9);
  await vi.waitFor(() => expect(title()?.value).toBe('Theirs'));
  expect(button('Delete')).toBeUndefined();
}, SLOW);
