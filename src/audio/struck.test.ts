import { describe, expect, it } from 'vitest';
import type { Heard } from './chordHearer';
import { heardIn } from './heard.fixture';
import { plucked } from './pluckTone.fixture';
import { ProvenChords } from './struck';

const SEEDS = [11, 12, 13];

// Setup lit up Am and A7 for a player who had strummed neither, from room noise and a ringing open string.
describe('chords heard with no drill to check them against', () => {
  const G = [3, 2, 0, 0, 0, 3];
  const proven = (heard: Heard[]) => {
    const p = new ProvenChords();
    return heard.flatMap((h) => p.take(h) ?? []);
  };

  it('proves the chord strummed and no other', () => {
    for (const seed of SEEDS) expect(new Set(proven(heardIn(plucked(G, 2, {}, 1.5, seed))))).toEqual(new Set(['G']));
  }, 30_000);

  it('proves nothing from single open strings', () => {
    for (const s of [0, 1, 2, 3, 4, 5]) {
      const open = [0, 1, 2, 3, 4, 5].map((i) => (i === s ? 0 : -1));
      expect(proven(heardIn(plucked(open, 1, {}, 1.2)))).toEqual([]);
    }
  });

  it('proves only the chords strummed one after another', () => {
    const takes = [G, [-1, 3, 2, 0, 1, 0], [0, 2, 2, 0, 0, 0]];
    for (const seed of SEEDS) {
      const audio = takes.map((g, i) => plucked(g, 2, {}, 1.5, seed + i));
      const all = new Float32Array(audio.reduce((n, a) => n + a.length, 0));
      audio.reduce((at, a) => (all.set(a, at), at + a.length), 0);
      expect(new Set(proven(heardIn(all)))).toEqual(new Set(['G', 'C', 'Em']));
    }
  }, 30_000);

  // A ringing chord can swell enough to arrive as a clean strike, sometimes as another chord.
  it('proves a chord only when a real attack named it', () => {
    const g = { chord: 'G', source: 'strike', grade: 'clean', rise: 3 } as Heard;
    const swell = { ...g, rise: 1 };
    expect(proven([g])).toEqual(['G']);
    expect(proven([swell])).toEqual([]);
    expect(proven([{ ...g, grade: 'partial' }])).toEqual([]);
    expect(proven([{ ...g, grade: 'partial' }, swell])).toEqual(['G']);
    expect(proven([g, { ...swell, chord: 'A7' }])).toEqual(['G']);
    expect(proven([g, { ...g, chord: null }, swell])).toEqual(['G']);
    expect(proven([{ ...g, source: 'sustain' }])).toEqual([]);
  });

  // Real strums, laptop and phone: a rough attack names nothing, and the chord is clear 0.2 s later.
  it('proves a chord its ring names after a rough attack', () => {
    const attack = { at: 1, chord: null, source: 'strike', rise: 40 } as Heard;
    const ring = { at: 1.2, chord: 'Am', source: 'sustain', grade: 'clean' } as Heard;
    expect(proven([attack, ring])).toEqual(['Am']);
    expect(proven([{ ...attack, chord: 'G', grade: 'partial' }, ring])).toEqual([]);
    expect(proven([{ ...attack, chord: 'Am', grade: 'partial' }, ring])).toEqual(['Am']);
  });
});
