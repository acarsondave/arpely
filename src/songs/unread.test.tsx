// @vitest-environment happy-dom
import { IDBFactory } from 'fake-indexeddb';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { songById } from '../plan/songs';

let root: Root;
let box: HTMLElement;

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  box = document.body.appendChild(document.createElement('div'));
  root = createRoot(box);
});
afterEach(async () => {
  await act(async () => root.unmount());
  box.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Account sync writes the store, then has every screen read it again. */
async function syncIn(write: () => Promise<unknown> = storeNewer) {
  await write();
  const { rereads } = await import('../store/db');
  await act(async () => rereads.forEach((r) => r()));
}

const button = (name: string) => [...box.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').includes(name));

async function type(label: string, value: string) {
  const input = label === 'tab' ? box.querySelector('textarea') : box.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);
  if (!input) throw new Error(`no ${label} field`);
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

/** Stores two songs with a chord this version doesn't know: an edit of a built-in song and one of the user's own. */
async function storeNewer() {
  const { appDb } = await import('../store/prefs');
  const { editable } = await import('./mine');
  const song = songById('stand-by-me');
  if (!song) throw new Error('no such song');
  const newer = { ...editable(song), sections: [{ label: 'Verse', bars: [{ chord: 'H9' }] }], updatedAt: 9 };
  const db = await appDb();
  await db.put('songs', song.id, newer as never);
  await db.put('songs', 'my-1', { ...newer, id: 'my-1', title: 'Mine' } as never);
}

async function open(search: string) {
  const { songsPage } = await import('./route');
  await act(async () => root.render(songsPage(search).body));
}

it('won’t open the editor over an edit it can’t read, and says so in the library', async () => {
  await storeNewer();
  await open('?song=stand-by-me&edit');
  await vi.waitFor(() => expect(box.textContent).toContain('Your edit can’t be read'));
  expect(box.querySelector('input')).toBeNull();
  await open('?song=my-1');
  await vi.waitFor(() => expect(box.textContent).toContain('This song can’t be read'));
  await open('');
  await vi.waitFor(() => expect(box.textContent).toContain('“Mine” and your edit of “Stand By Me” can’t be read'));
}, 30_000); // Loads the whole songs page afresh: 1.8 s of the 1.9 here, and past 5 s on a busy server.

it('says when the saved songs can’t be read at all', async () => {
  const { appDb } = await import('../store/prefs');
  const db = await appDb();
  vi.spyOn(db, 'getAll').mockRejectedValue(new Error('disk'));
  await open('');
  await vi.waitFor(() => expect(box.textContent).toContain('Your saved songs can’t be read'));
}, 30_000);

it('refuses to save over a stored song it can’t read', async () => {
  await storeNewer();
  const { appDb } = await import('../store/prefs');
  const { editable, saveSong } = { ...(await import('./mine')), ...(await import('./saveSong')) };
  const song = songById('stand-by-me');
  if (!song) throw new Error('no such song');
  await expect(saveSong({ ...editable(song), updatedAt: 10 })).rejects.toThrow('newer version');
  expect(await (await appDb()).get('songs', 'stand-by-me')).toMatchObject({ updatedAt: 9 });
});

it.each(['stand-by-me', 'my-1'])('keeps the draft open on %s when an edit it can’t read syncs in, with Save off and the reason', async (id) => {
  const { editable, saveSong } = { ...(await import('./mine')), ...(await import('./saveSong')) };
  const song = songById('stand-by-me');
  if (!song) throw new Error('no such song');
  await saveSong({ ...editable(song), id, updatedAt: 5 });
  await open(`?song=${id}&edit`);
  await vi.waitFor(() => expect(box.querySelector('input')).not.toBeNull());
  const remove = id === 'my-1' ? 'Delete song' : 'Restore original';
  await type('Song title', 'My draft');
  expect(button('Save')?.disabled).toBe(false);
  expect(button(remove)).toBeDefined();
  await syncIn();
  await vi.waitFor(() => expect(box.textContent).toMatch(/Saving and (deleting|restoring) are off\./));
  expect(box.querySelector<HTMLInputElement>('input[aria-label="Song title"]')?.value).toBe('My draft');
  expect(button('Save')?.disabled).toBe(true);
  expect(button(remove)).toBeUndefined();
});

it('keeps the draft of an editor that only opened once a readable song synced in', async () => {
  const { editable } = await import('./mine');
  const song = songById('stand-by-me');
  if (!song) throw new Error('no such song');
  await storeNewer();
  await open('?song=my-1&edit');
  await vi.waitFor(() => expect(box.textContent).toContain('This song can’t be read'));
  const { appDb } = await import('../store/prefs');
  await syncIn(async () => (await appDb()).put('songs', 'my-1', { ...editable(song), id: 'my-1', updatedAt: 10 }));
  await vi.waitFor(() => expect(button('Save')?.disabled).toBe(false));
  await type('Song title', 'My draft');
  await syncIn();
  await vi.waitFor(() => expect(box.textContent).toMatch(/Saving and (deleting|restoring) are off\./));
  expect(box.querySelector<HTMLInputElement>('input[aria-label="Song title"]')?.value).toBe('My draft');
});

it('keeps a tab being written open when an edit it can’t read syncs in over its song', async () => {
  localStorage.setItem('arpely.flags', 'tabs');
  const { editable, saveSong } = { ...(await import('./mine')), ...(await import('./saveSong')) };
  const song = songById('stand-by-me');
  if (!song) throw new Error('no such song');
  await saveSong({ ...editable(song), id: 'my-1', updatedAt: 5 });
  await open('?riff=new&song=my-1');
  await vi.waitFor(() => expect(box.querySelector('textarea')).not.toBeNull());
  await type('tab', 'e|--0--|');
  await syncIn();
  const { savedSongs } = await import('../plan/savedSongs');
  await vi.waitFor(() => expect(savedSongs().has('my-1')).toBe(false));
  expect(box.querySelector('textarea')?.value).toBe('e|--0--|');
  localStorage.removeItem('arpely.flags');
});

it('says why, not “Try again”, when Save finds an edit this tab hasn’t caught up with', async () => {
  await open('?song=stand-by-me&edit');
  await vi.waitFor(() => expect(box.querySelector('input')).not.toBeNull());
  await type('Song title', 'My draft');
  await storeNewer();
  await act(async () => button('Save')?.click());
  await vi.waitFor(() => expect(box.textContent).toMatch(/Saving and (deleting|restoring) are off\./));
  expect(box.textContent).not.toContain('Try again');
  expect(box.querySelector<HTMLInputElement>('input[aria-label="Song title"]')?.value).toBe('My draft');
});

it.each(['stand-by-me', 'my-1'])('refuses to delete or restore %s over an edit it can’t read, and keeps its taps', async (id) => {
  await storeNewer();
  const { appDb } = await import('../store/prefs');
  const { deleteSong, UnreadEdit } = await import('./saveSong');
  const { editedKey } = await import('./timings');
  const key = id === 'my-1' ? id : editedKey(id);
  const db = await appDb();
  await db.put('timings', key, { songId: key, videoId: 'b-D5yAAXYng', at: [1], end: 3, beatsPerBar: 4 });
  await expect(deleteSong(id)).rejects.toBeInstanceOf(UnreadEdit);
  expect(await db.get('songs', id)).toMatchObject({ updatedAt: 9 });
  expect(await db.get('timings', key)).toBeDefined();
});

it('says a chart is the original, and still opens its tab editor', async () => {
  localStorage.setItem('arpely.flags', 'tabs');
  await storeNewer();
  await open('?song=stand-by-me');
  await vi.waitFor(() => expect(box.textContent).toContain('The original. Your edit can’t be read.'));
  await open('?riff=new&song=stand-by-me');
  await vi.waitFor(() => expect(box.textContent).toContain('Stand By Me tab'));
  await open('?riff=new&song=my-1');
  await vi.waitFor(() => expect(box.textContent).toContain('This song can’t be read'));
  localStorage.removeItem('arpely.flags');
});
