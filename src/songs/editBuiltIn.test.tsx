// @vitest-environment happy-dom
import { IDBFactory } from 'fake-indexeddb';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { useMySongs } from '../plan/savedSongs';
import { SONGS, songById, type Song } from '../plan/songs';
import { appDb } from '../store/prefs';
import { draftOf, editable, finish, setBpm } from './mine';
import { deleteSong, saveSong } from './saveSong';
import { editedKey } from './timings';

it('puts an edited built-in song in the original’s place, and restores it with its own timing kept', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const db = await appDb();
  let [seen, status]: [readonly Song[], string] = [[], ''];
  const Probe = () => {
    ({ songs: seen, status } = useMySongs());
    return null;
  };
  const root = createRoot(document.createElement('div'));
  await act(async () => root.render(<Probe />));
  await vi.waitFor(() => expect(status).toBe('ready'));
  const original = songById('stand-by-me');
  if (!original) throw new Error('no such song');

  await act(async () => saveSong(finish(setBpm(draftOf(editable(original)), 100), 5)));
  await db.put('timings', original.id, { songId: original.id, videoId: 'b-D5yAAXYng', at: [1], end: 3, beatsPerBar: 4 });
  await db.put('timings', editedKey(original.id), { songId: editedKey(original.id), videoId: 'b-D5yAAXYng', at: [2], end: 4, beatsPerBar: 4 });
  expect(seen.map((s) => s.id)).toEqual(SONGS.map((s) => s.id));
  expect(seen.find((s) => s.id === original.id)?.bpm).toBe(100);

  await act(async () => deleteSong(original.id));
  expect(seen.find((s) => s.id === original.id)).toBe(original);
  expect(await db.get('timings', original.id)).toBeDefined();
  expect(await db.get('timings', editedKey(original.id))).toBeUndefined();
  await act(async () => root.unmount());
  db.close();
});
