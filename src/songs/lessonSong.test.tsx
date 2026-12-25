// @vitest-environment happy-dom
import { IDBFactory } from 'fake-indexeddb';
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount, mountHook } from '../app/testDom';
import jolene from '../plan/fixtures/lessons/jolene.json';
import { songFrom } from '../plan/reading';
import type { Song } from '../plan/songs';
import { useSongState } from './songState';

beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()));
afterEach(() => vi.unstubAllGlobals());

it('names the chord sounding from the moment it comes in, between beats too', () => {
  const song: Song = { id: 't', title: 'T', artist: '', bpm: 60, beatsPerBar: 4, strum: '', slotted: true, chords: ['G', 'C'], sections: [{ label: 'A', bars: [{ chord: 'G', then: [{ chord: 'C', at: 1.5 }] }] }] };
  const s = mountHook(() => useSongState(song));
  const nameAt = (pos: number) => {
    act(() => s.current().clock.jump(pos));
    return s.current().now;
  };
  expect([nameAt(1.4), nameAt(1.5)]).toEqual(['G', 'C']);
  s.unmount();
});

it('never opens in the chart editor, which would drop what its bars can’t hold', async () => {
  const { appDb } = await import('../store/prefs');
  const { songsPage } = await import('./route');
  const song = songFrom(jolene, 1);
  await (await appDb()).put('songs', song.id, song);
  const { el, unmount } = mount(songsPage(`?song=${song.id}&edit`).body);
  await vi.waitFor(() => expect(el.querySelector('h1')?.textContent).toBe(song.title));
  expect(el.querySelector('input[aria-label="Song title"]')).toBeNull();
  unmount();
}, 30_000); // Loads the whole songs page, like unread.test.tsx.
