import { describe, expect, it } from 'vitest';
import { StruckChords } from './chordAnswer';
import type { Heard } from './chordHearer';
import { ProvenChords } from './struck';

describe('one strum, from its attack into its ring', () => {
  const answered = (heard: Heard[]) => {
    const s = new StruckChords();
    return heard.flatMap((h) => s.take(h) ?? []);
  };

  // Real phone strums: Am and D from the low E, two of the chord's own strings clear and the open one ringing.
  it('counts an open string ringing outside the chord, but only after a strong attack', () => {
    const am = { at: 1, chord: 'Am', source: 'strike', grade: 'partial', rise: 40, rang: 2 } as Heard;
    const ringing = { chord: 'Am', suspects: [{ string: 0, midi: 40, kind: 'extra', confidence: 1 }] } as unknown as Heard['ringing'];
    expect(answered([am])).toEqual([]);
    expect(answered([{ ...am, ringing }])).toEqual(['Am']);
    expect(answered([{ ...am, ringing, rise: 4.9 }])).toEqual([]);
    expect(answered([{ ...am, ringing, rang: 1 }])).toEqual([]);
    // The same when the attack names nothing and the ring does.
    const attack = { at: 1, chord: null, source: 'strike', rise: 40 } as Heard;
    const ring = { ...am, at: 1.25, source: 'sustain', rise: undefined } as Heard;
    expect(answered([attack, { ...ring, ringing }])).toEqual(['Am']);
    expect(answered([attack, ring])).toEqual([]);
  });

  it('takes a weaker jump just after a strong attack as the same strum', () => {
    const attack = { at: 1, chord: null, source: 'strike', rise: 40 } as Heard;
    const ring = { at: 1.3, chord: 'Am', source: 'sustain', grade: 'clean', rang: 3 } as Heard;
    const bump = (at: number, rise: number) => ({ ...attack, at, rise });
    expect(answered([attack, bump(1.19, 2), ring])).toEqual(['Am']);
    expect(answered([attack, bump(1.21, 2), ring])).toEqual([]);
    const setup = (heard: Heard[]) => { const p = new ProvenChords(); return heard.flatMap((h) => p.take(h) ?? []); };
    expect(setup([attack, bump(1.19, 2), ring])).toEqual(['Am']);
    expect(setup([attack, bump(1.21, 2), ring])).toEqual([]);
    expect(answered([{ ...ring, source: 'strike', at: 1, rise: 40 } as Heard, { ...ring, source: 'strike', at: 1.19, rise: 2 } as Heard])).toEqual(['Am']);
    // After a weak attack, or with no measured jump, it is a new strum.
    const g = { at: 1, chord: 'G', source: 'strike', grade: 'clean', rise: 3 } as Heard;
    expect(answered([g, { ...g, at: 1.19 }])).toEqual(['G', 'G']);
    expect(answered([{ ...g, rise: 40 }, { ...g, at: 1.19, rise: undefined } as Heard])).toEqual(['G', 'G']);
    // The clock starts again when the microphone changes.
    expect(answered([{ ...g, at: 120, rise: 40 }, { ...g, at: 1 }])).toEqual(['G', 'G']);
    // As strong as the first, it is a new strum, and it can answer again.
    expect(answered([{ ...ring, source: 'strike', at: 1, rise: 40 } as Heard, { ...ring, source: 'strike', at: 1.19, rise: 5 } as Heard])).toEqual(['Am', 'Am']);
  });
});
