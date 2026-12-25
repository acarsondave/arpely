import { describe, expect, it } from 'vitest';
import { beyondKept, freeable } from './clipNames';
import type { Clip } from './db';

// Fake sizes stand in for real video: 700 MB each, so three sittings weigh 2.1 GB.
const clip = (id: string, at: number, size = 7e8, kept?: boolean): Clip => ({ id, check: id, at, view: 0, seconds: 25, kept, video: { size } as Blob });

describe('the keep rule', () => {
  it('lets the oldest unpinned sittings go past 2 GB, never a pinned one', () => {
    expect(beyondKept([clip('pinned', 0, 7e8, true), clip('old', 1), clip('mid', 2), clip('new', 3), clip('now', 4)], 'now')).toEqual(['old', 'mid']);
  });

  it('keeps sessions under the cap when pinned videos alone are near it', () => {
    expect(beyondKept([clip('pinned', 0, 1.9e9, true), clip('a', 1), clip('b', 2)], 'b')).toEqual([]);
  });

  it('never drops the sitting being filmed, even when it alone is past the cap', () => {
    expect(beyondKept([clip('pinned', 0, 7e8, true), clip('mid', 2), clip('huge', 3, 3e9)], 'huge')).toEqual(['mid']);
    // Two angles of one sitting go together.
    expect(beyondKept([{ ...clip('a', 1), id: 'a0' }, { ...clip('a', 2), id: 'a1' }, clip('b', 3, 1.5e9)], 'b')).toEqual(['a0', 'a1']);
  });

  it('stays under 10 sessions however small they are', () => {
    const clips = Array.from({ length: 12 }, (_, i) => clip(`s${i}`, i, 1));
    expect(beyondKept(clips, 's11').sort()).toEqual(['s0', 's1']);
  });

  it('Free lets the oldest unpinned sittings go down to 1.2 GB, never the newest or a pinned one', () => {
    const ids = (cs: Clip[]) => cs.map((c) => c.id);
    expect(ids(freeable([clip('pinned', 0, 7e8, true), clip('a', 1, 6e8), clip('b', 2, 6e8), clip('c', 3, 6e8)]))).toEqual(['a']);
    expect(ids(freeable([clip('old', 1, 5e8), clip('huge', 2, 1.9e9)]))).toEqual(['old']);
    expect(freeable([clip('a', 1, 5e8), clip('b', 2, 5e8)])).toEqual([]);
    // A newest sitting of only pinned clips doesn't count: the newest unpinned footage still stays.
    expect(ids(freeable([clip('a', 1, 1e9), clip('b', 2, 1e9), clip('p', 3, 1e8, true)]))).toEqual(['a']);
  });
});
