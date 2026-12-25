// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import type { Song } from '../plan/songs';
import type { ChordName } from '../store/chords';
import { useSongState, type SongState } from '../songs/songState';
import { timeline } from '../songs/timeline';
import { changesOf, fitName, needOf, slotPx, type Change } from './chordFit';
import { songTab } from './chartTab';
import { TabRoll } from './TabRoll';

// The chart runs on its own clock here, with no guitar to wait for.
vi.mock('../app/songSound', () => ({ songSound: { use: () => false, set: async () => {} } }));

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

type At = [ChordName, number];
const song = (beatsPerBar: number, bpm: number, ...bars: [ChordName, ...At[]][]): Song => ({
  id: 't', title: 'T', artist: 'A', bpm, beatsPerBar, strum: 'D-DUDU', slotted: true, chords: ['G'],
  sections: [{ label: 'Verse', bars: bars.map(([chord, ...then]) => ({ chord, ...(then.length ? { then: then.map(([c, at]) => ({ chord: c, at })) } : {}) })) }],
});

describe('chord names', () => {
  const NAMES: ChordName[] = ['G', 'F#m', 'D/F#', 'Gmaj7', 'Bbmaj7'];
  const at = (chord: string, slots: number, lead: boolean, index: number): Change => ({ bar: { index } as Change['bar'], chord, from: 0, to: slots, lead });

  it('stay inside their own room, whatever the name, bar number and slot', () => {
    for (const chord of NAMES)
      for (const slots of [1, 2, 8])
        for (const lead of [true, false])
          for (const index of [0, 103])
            // One bar of 6/8 across a 320 and a 390 px phone, the roll's own slots, and four bars across a desktop.
            for (const px of [48, 58, 33, 20.4]) {
              const c = at(chord, slots, lead, index);
              if (px < needOf([c]).least) continue; // the tab spreads instead
              const fit = fitName(c, slots * px, 20);
              const where = `${chord}, ${slots} slots of ${px}, bar ${index + 1}`;
              expect(fit.width, where).toBeLessThanOrEqual(slots * px + 1e-6);
              expect(fit.size, where).toBeGreaterThanOrEqual(14 - 1e-6);
              if (!lead) expect(fit.num, where).toBe(false);
            }
  });

  it('are full size with their number where there is room, then lose the number, then set the quality smaller', () => {
    const c = at('Bbmaj7', 1, true, 103);
    const { full, least } = needOf([c]);
    expect(fitName(c, 200, 20)).toMatchObject({ size: 20, scale: 1, num: true });
    expect(fitName(c, full, 20)).toMatchObject({ scale: 1, num: false });
    expect(fitName(c, least, 20).scale).toBeCloseTo(0.72);
    expect(fitName(c, least - 10, 20).width).toBeLessThanOrEqual(least - 10 + 1e-6);
  });

  it('widen the roll, but past the next downbeat only as far as they must', () => {
    const need = { full: 70, least: 56 };
    expect(slotPx(33, 100, need)).toBe(70);
    expect(slotPx(33, 60.5, need)).toBe(60);
    expect(slotPx(33, 45, need)).toBe(56);
    expect(slotPx(80, 45, need)).toBe(80);
  });

  it('keep a slot of their own in a tab that counts fewer slots than the song has beats', () => {
    const all = changesOf(timeline(song(6, 180, ['G', ['D', 1], ['Em', 2]])).bars, 4, 6);
    expect(new Set(all.map((c) => c.from)).size).toBe(3);
    expect(needOf(all).full).toBeLessThan(200);
  });
});

/* At these tempos a bar's own instant divides back to a hair before it, for some bars. */
describe.each([
  ['3/4', 3, 100],
  ['6/8', 6, 209.6],
])('the chord highlighted in %s', (_, beats, bpm) => {
  it('changes on the beat it is written on, in the roll and the lines, as the song plays', () => {
    vi.useFakeTimers({ toFake: ['performance', 'requestAnimationFrame', 'cancelAnimationFrame'] });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 700, height: 900 } as DOMRect);
    const last = beats - 1;
    const one = song(beats, bpm, ...Array.from({ length: 12 }, (): [ChordName, ...At[]] => ['G', ['D', 1], ['Em', last]]));
    let s: SongState | undefined;
    const Screen = () => {
      s = useSongState(one);
      return <TabRoll song={one} tab={songTab(one, s.t)} s={s} />;
    };
    const { el, unmount } = mount(<Screen />);
    const lit = () => ['[aria-label=Tab]', '[data-line]'].map((x) => el.querySelector(`${x} .text-tint-text .font-bold`)?.textContent);
    const count = () => el.querySelector('[aria-label=Tab] .num.absolute.text-tint-text')?.textContent;
    // Stopped on each bar line: the first chord, and the count on 1.
    for (let bar = 0; bar < 12; bar++) {
      act(() => s?.clock.seek(bar * s.t.barSeconds));
      expect([s?.now, ...lit(), count()?.[0]], `bar ${bar + 1}`).toEqual(['G', 'G', 'G', '1']);
    }
    // Played through two bars, a frame at a time.
    act(() => s?.clock.seek(0));
    act(() => s?.clock.toggle());
    const seen = new Set<string>();
    while (s && s.clock.pos < 2 * s.t.barSeconds) {
      const at = Math.floor((s.clock.pos * bpm) / 60 + 1e-6);
      const want = at % beats === 0 ? 'G' : at % beats < last ? 'D' : 'Em';
      expect([s.now, ...lit()], `beat ${at + 1}, ${s.clock.pos.toFixed(3)} s`).toEqual([want, want, want]);
      seen.add(`${at}`);
      act(() => void vi.advanceTimersByTime(48));
    }
    expect(seen.size).toBe(2 * beats);
    unmount();
  }, 60_000); // Draws the tab about 100 times; slow on a busy VPS.
});
