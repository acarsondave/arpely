import { describe, expect, it } from 'vitest';
import { StruckChords } from './chordAnswer';
import type { Heard } from './chordHearer';
import { heardIn } from './heard.fixture';
import { plucked } from './pluckTone.fixture';

describe('chords strummed as answers', () => {
  const answered = (heard: Heard[]) => {
    const s = new StruckChords();
    return heard.flatMap((h) => s.take(h) ?? []);
  };

  it('answers with a strum, not with a swell or the ring of one brushed string', () => {
    const g = { chord: 'G', source: 'strike', grade: 'clean', rise: 3 } as Heard;
    const swell = { ...g, rise: 1 };
    expect(answered([g, swell])).toEqual(['G']);
    expect(answered([swell])).toEqual([]);
    expect(answered([{ ...g, grade: 'partial', rang: 1 }, swell])).toEqual([]);
  });

  // Real strums, laptop and phone: a rough attack names nothing, and the chord is clear 0.2 s later.
  it('lets the ring name a strum whose attack named nothing', () => {
    const attack = { at: 1, chord: null, source: 'strike', rise: 40 } as Heard;
    const ring = { at: 1.2, chord: 'Am', source: 'sustain', grade: 'clean', rang: 3 } as Heard;
    for (const settle of [ring, { ...ring, source: 'strike', rise: 0.8 } as Heard]) {
      expect(answered([attack, settle, { ...ring, at: 1.4 }])).toEqual(['Am']);
      // A bump over a ringing chord, a ring long after the attack, and (last) a ring of another chord.
      expect(answered([{ ...attack, rise: 4.9 }, settle])).toEqual([]);
      expect(answered([{ ...attack, rise: 5 }, settle])).toEqual(['Am']);
      expect(answered([attack, { ...settle, at: 1.44 }])).toEqual(['Am']);
      expect(answered([attack, { ...settle, at: 1.46 }])).toEqual([]);
      // A chord ringing when the listener opened, and a late report of an older ring.
      expect(answered([{ ...attack, rise: undefined }, settle])).toEqual([]);
      expect(answered([attack, { ...settle, at: 0.9 }])).toEqual([]);
      expect(answered([{ ...attack, chord: 'G', grade: 'partial', rang: 1 }, settle])).toEqual([]);
    }
    expect(answered([attack, ring, { ...attack, at: 3 }, { ...ring, at: 3.2 }])).toEqual(['Am', 'Am']);
  });

  it('answers a strum with a string muted, and never one or two brushed strings', () => {
    const answers = (frets: number[], seed: number) => answered(heardIn(plucked(frets, 2, {}, 1.2, seed)));
    for (const seed of [11, 13, 14]) {
      for (const s of [0, 1, 2, 3, 4, 5]) expect(answers([0, 1, 2, 3, 4, 5].map((i) => (i === s ? 0 : -1)), seed)).toEqual([]);
      for (const pair of [[0, 2, -1, -1, -1, -1], [-1, -1, -1, 0, 0, -1], [-1, -1, -1, -1, 0, 0], [0, 0, -1, -1, -1, -1]]) expect(answers(pair, seed)).toEqual([]);
      expect(new Set(answers([3, -1, 0, 0, 0, 3], seed))).toEqual(new Set(['G']));
      expect(new Set(answers([-1, -1, -1, 2, 3, 2], seed))).toEqual(new Set(['D']));
    }
  }, 30_000);

  it('answers once per strike, not again for the ring', () => {
    expect(answered(heardIn(plucked([-1, -1, 0, 2, 3, 2], 1, {}, 1.6)))).toEqual(['D']);
  });
});
