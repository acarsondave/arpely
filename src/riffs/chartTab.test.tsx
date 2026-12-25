// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import type { Song } from '../plan/songs';
import { useSongState, type SongState } from '../songs/songState';
import { timeline } from '../songs/timeline';
import { songTab } from './chartTab';
import { clear, gridOf, gridSlots, moveTo, riffRecord, tap, writtenSlots } from './draft';
import type { Mark, Note } from './model';
import { TabRoll } from './TabRoll';

afterEach(() => void vi.restoreAllMocks());

const song = (over: Partial<Song> = {}): Song => ({
  id: 't',
  title: 'T',
  artist: 'A',
  bpm: 120,
  beatsPerBar: 4,
  strum: 'D-DU-UDU',
  slotted: true,
  chords: ['G', 'C'],
  sections: [{ label: 'Verse', bars: [{ chord: 'G' }, { chord: 'C' }, { chord: 'G' }, { chord: 'C' }] }],
  ...over,
});
const saved = (notes: Note[], bar: number, slots: number, marks?: Mark[]) => riffRecord({ name: 'T', bpm: 120, notes, marks, bar, slots, songId: 't' }, undefined, 1);
const G = [[5, 3], [4, 2], [3, 0], [2, 0], [1, 0], [0, 3]].sort();
const at = (notes: readonly Note[], t: number) => notes.filter((n) => n.t === t).map((n) => [n.s, n.f]).sort();

describe('songTab', () => {
  it('writes a song with no tab as its chords: the shape once a bar, then the strums that repeat it', () => {
    const s = song();
    const tab = songTab(s, timeline(s));
    expect([tab.bar, tab.own]).toEqual([8, 0]);
    expect(at(tab.notes, 0)).toEqual(G);
    expect(new Set(tab.notes.map((n) => n.t))).toEqual(new Set([0, 8, 16, 24]));
    expect(tab.strokes.filter((k) => k.t < 8).map((k) => k.t)).toEqual([2, 3, 5, 6, 7]);
    expect(tab.hands.get(3)).toBe('U');
  });

  it('plays the saved tab first and carries on in chords from the bar it stops at', () => {
    const s = song();
    const tab = songTab(s, timeline(s), saved([{ s: 5, f: 3, t: 0 }, { s: 3, f: 2, t: 9 }], 8, 16, [{ s: 5, t: 0, k: '~' }]));
    expect(tab.own).toBe(2);
    expect(tab.notes.filter((n) => n.t < 16)).toHaveLength(2);
    expect(tab.strokes.every((k) => k.t >= 16)).toBe(true);
    expect(at(tab.notes, 16)).toEqual(G);
    expect(tab.marks).toEqual([{ s: 5, t: 0, k: '~' }]);
  });

  it('spreads a tab in quarters onto the song’s eighths', () => {
    const s = song();
    const tab = songTab(s, timeline(s), saved([{ s: 5, f: 3, t: 0 }, { s: 5, f: 5, t: 3 }], 4, 4));
    expect(tab.notes.filter((n) => n.t < 8).map((n) => n.t)).toEqual([0, 6]);
  });

  it('lets the chord ring for the bar when the sheet gives arrows with no count', () => {
    const s = song({ strum: 'DUD' });
    const tab = songTab(s, timeline(s));
    expect(at(tab.notes, 0)).toEqual(G);
    expect([tab.strokes.length, tab.hands.size]).toEqual([0, 0]);
  });
});

describe('fixing a tab', () => {
  const notes = [{ s: 5, f: 3, t: 0 }, { s: 4, f: 2, t: 1 }];
  const marks: Mark[] = [{ s: 4, t: 1, k: '~' }];

  it('replaces the wrong note under the caret, and drops how the old one was played', () => {
    const g = tap(clear(moveTo(gridOf(notes, 8, marks), 1)), 4, 3);
    expect(g.notes).toEqual([{ s: 5, f: 3, t: 0 }, { s: 4, f: 3, t: 1 }]);
    expect(g.marks).toEqual([]);
  });

  it('doesn’t keep the saved marks once an edit took the last one away', () => {
    const old = saved(notes, 8, 8, marks);
    expect(riffRecord({ name: 'T', bpm: 120, notes, marks: [], bar: 8, slots: 8 }, old, 2)).not.toHaveProperty('marks');
  });

  it('leaves the next bar to the chords when the taps fill a bar exactly', () => {
    let g = gridOf([], 8);
    for (let f = 0; f < 8; f++) g = tap(g, 5, f);
    expect([gridSlots(g), writtenSlots(g)]).toEqual([16, 8]);
    const s = song();
    const tab = songTab(s, timeline(s), saved(g.notes, g.bar, writtenSlots(moveTo(g, 24))));
    expect(tab.own).toBe(1);
    expect(at(tab.notes, 8)).toEqual(at(songTab(s, timeline(s)).notes, 8));
  });

  it('keeps a last bar that only has muted strings', () => {
    expect(writtenSlots(gridOf([{ s: 5, f: 3, t: 0 }], 8, [{ s: 4, t: 9, k: 'x' }]))).toBe(16);
  });

  it('keeps a riff in quarters in quarters, so it plays at the speed it did', () => {
    const quarters = [0, 1, 2, 3].map((t) => ({ s: 5, f: 3, t }));
    expect(gridOf(quarters, 4)).toMatchObject({ bar: 4, notes: quarters });
  });

  it.each([[2, 6], [3, 6], [4, 8], [1, 8]])('opens a song’s tab written %i to the bar on the song’s %i eighths', (bar, onto) => {
    const g = gridOf([{ s: 5, f: 3, t: bar }], bar, [{ s: 5, t: bar, k: '~' }], onto);
    expect([g.bar, g.notes[0]?.t, g.marks[0]?.t]).toEqual([onto, onto, onto]);
  });
});

it('moves on a bar when a phone is swiped by less than one', () => {
  // A phone shows less than a bar at a time, so landing on the bar the swipe is still in would undo every swipe.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 322, height: 520 } as DOMRect);
  HTMLElement.prototype.setPointerCapture = () => undefined;
  const one = song();
  let s: SongState | undefined;
  const Screen = () => {
    s = useSongState(one);
    return <TabRoll song={one} tab={songTab(one, s.t)} s={s} />;
  };
  const { el, unmount } = mount(<Screen />);
  const roll = el.querySelector('[role=group][aria-label=Tab]');
  const send = (type: string, clientX: number) => act(() => void roll?.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true, pointerId: 1, button: 0, clientX })));
  const swipe = (from: number, to: number) => {
    send('pointerdown', from);
    send('pointermove', to);
    send('pointerup', to);
  };
  swipe(300, 60);
  expect(s?.bar).toBe(1);
  swipe(60, 300);
  expect(s?.bar).toBe(0);
  unmount();
});

it('draws only the bars in view, wherever the song is, so a long song costs no more a frame than a short one', () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 322, height: 520 } as DOMRect);
  const long = song({ sections: [{ label: 'Verse', bars: Array.from({ length: 60 }, () => ({ chord: 'G' })) }] });
  let s: SongState | undefined;
  const Screen = () => {
    s = useSongState(long);
    return <TabRoll song={long} tab={songTab(long, s.t)} s={s} />;
  };
  const { el, unmount } = mount(<Screen />);
  const drawn = () => [...el.querySelectorAll('[role=group][aria-label=Tab] button')].map((b) => b.getAttribute('aria-label'));
  expect(drawn()[0]).toBe('Bar 1, G');
  expect(drawn().length).toBeLessThan(6);
  act(() => s?.clock.seek(40 * s.t.barSeconds));
  expect(drawn()).toContain('Bar 41, G');
  expect(drawn().length).toBeLessThan(6);
  unmount();
}, 30_000); // Mounts a 60-bar song: 1.4 to 2.5 s on a busy VPS, and once over 5 s, hence the longer limit.
