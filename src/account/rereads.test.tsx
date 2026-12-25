// @vitest-environment happy-dom
import { IDBFactory } from 'fake-indexeddb';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { qualityPref } from '../app/camera';
import { useMyRiffs } from '../riffs/mine';
import { BOX_LICK } from '../riffs/model';
import { useMySongs } from '../plan/savedSongs';
import { addBar, finish, newDraft } from '../songs/mine';
import { useTimings } from '../songs/timings';
import { appDb } from '../store/prefs';
import { reread } from './session';

it('shows what sync brought in on screens that had already read their own copy', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  let seen: unknown[] = [];
  const Probe = () => {
    seen = [useMyRiffs().riffs.map((r) => r.id), [...useMySongs().byId.keys()], [...useTimings().byId.keys()], qualityPref.use()];
    return null;
  };
  const root = createRoot(document.createElement('div'));
  await act(async () => root.render(<Probe />));
  await act(async () => void (await qualityPref.ready()));
  expect(seen).toEqual([[], [], [], '720p']);

  const song = finish(addBar({ ...newDraft(), title: 'Theirs' }, 0, 'G'), 1);
  const db = await appDb();
  await db.commit([
    { store: 'riffs', key: 'r1', value: { ...BOX_LICK, id: 'r1', speed: 70, updatedAt: 1 } as never },
    { store: 'songs', key: song.id, value: song },
    { store: 'timings', key: 's1', value: { songId: 's1', videoId: 'v', at: [0], end: 1, beatsPerBar: 4 } },
    { store: 'prefs', key: 'videoQuality', value: '1080p' },
  ]);
  await act(async () => reread());
  await vi.waitFor(() => expect(seen).toEqual([['r1'], [song.id], ['s1'], '1080p']));
  await act(async () => root.unmount());
  db.close();
});
