// @vitest-environment happy-dom
import { IDBFactory } from 'fake-indexeddb';
import { act, useLayoutEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Song } from '../plan/songs';
import { songById } from '../plan/songs';
import { useSongState, type SongState } from './songState';
import type { UserRiff } from '../store/db';

let root: Root;
let s: SongState;
const Probe = ({ song }: { song: Song }) => {
  const now = useSongState(song);
  useLayoutEffect(() => {
    s = now;
  });
  return null;
};
const open = (song: Song, search = '') => {
  history.replaceState(null, '', `/songs?song=${song.id}${search}`);
  act(() => root.render(<Probe song={song} />));
};

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('indexedDB', new IDBFactory());
  root = createRoot(document.createElement('div'));
});
afterEach(() => act(() => root.unmount()));

const song = songById('stand-by-me') as Song;
/** A lesson's chart may name a chord no diagram exists for. */
const odd: Song = { ...song, id: 'my-odd', sections: [{ label: 'Verse', bars: [{ chord: 'G' }, { chord: 'H7#13b9' }] }] };

it('offers Tab on a song with no flag set, and opens on it from the tab editor', () => {
  open(song);
  expect([s.hasTab, s.view]).toEqual([true, 'chords']);
  act(() => s.setView('tab'));
  expect(s.view).toBe('tab');
  act(() => root.render(null));
  open(song, '&tab');
  expect(s.view).toBe('tab');
});

it('offers no Tab where a chord has no shape, until the song has a tab of its own', async () => {
  open(odd, '&tab');
  expect([s.hasTab, s.view]).toEqual([false, 'chords']);
  const { saveRiff } = await import('../riffs/mine');
  const tab: UserRiff = { id: 'r', name: 'Odd', bpm: 120, slots: 16, bar: 8, notes: [{ s: 0, f: 3, t: 0 }], speed: 100, songId: odd.id, updatedAt: 1 };
  await act(() => saveRiff(tab));
  expect([s.hasTab, s.view]).toEqual([true, 'tab']);
});

it('counts a silent bar as written', () => {
  open({ ...odd, id: 'my-rest', sections: [{ label: 'Verse', bars: [{ chord: 'G' }, { chord: 'N.C.' }] }] });
  expect(s.hasTab).toBe(true);
});
