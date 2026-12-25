import type { StrumVerdict } from 'ear-engine';
import { describe, expect, it } from 'vitest';
import { accepted } from './accepted';
import { StruckChords } from './chordAnswer';
import type { Heard } from './chordHearer';
import { ProvenChords } from './struck';

const OPEN_A = { string: 1, midi: 45, kind: 'extra' as const, confidence: 1 };
/** A real laptop Dm over the open A: one string clear, one silent, two quiet, and the engine sure of it. */
const dm = (change: Partial<StrumVerdict> = {}) => ({
  verdict: 'accept', reason: 'ok', confidence: 0.7, ringing: [OPEN_A],
  strings: ([[50, 1.6], [57, 0], [62, 0.4], [65, 0.2]] as const).map(([midi, presence]) => ({ midi, presence, status: presence >= 0.45 ? 'ok' : presence >= 0.1 ? 'weak' : 'missing' })),
  ...change,
}) as StrumVerdict;
const strum = (at: number, v: StrumVerdict) => ({ at, source: 'strike', rise: 40, chord: 'Dm', ...accepted('Dm', v) }) as Heard;

describe('a strum that is clean but for an open string ringing on', () => {
  const quiz = (...heard: Heard[]) => { const s = new StruckChords(); return heard.flatMap((h) => s.take(h) ?? []); };
  const setup = (...heard: Heard[]) => { const p = new ProvenChords(); return heard.flatMap((h) => p.take(h) ?? []); };

  it('answers in the ear quiz, and proves the chord in setup the second time', () => {
    expect(accepted('Dm', dm())).toMatchObject({ grade: 'partial', rang: 1, onlyRinging: true });
    expect(quiz(strum(1, dm()))).toEqual(['Dm']);
    expect(setup(strum(1, dm()))).toEqual([]);
    expect(setup(strum(1, dm()), strum(3, dm()))).toEqual(['Dm']);
  });

  it('does neither when the engine is unsure, or two of its own strings are silent', () => {
    const silent = dm().strings.map((s, i) => (i === 2 ? { ...s, presence: 0, status: 'missing' as const } : s));
    for (const v of [dm({ confidence: 0.4 }), dm({ strings: silent }), dm({ confidence: 0.4, ringing: undefined })]) {
      expect(accepted('Dm', v).onlyRinging).toBeUndefined();
      expect(quiz(strum(1, v))).toEqual([]);
      expect(setup(strum(1, v), strum(3, v))).toEqual([]);
    }
  });
  // A bump or a light pluck of the open A over an older Dm, still ringing.
  it('does neither without a strong attack', () => {
    for (const rise of [2, 4.9, undefined]) {
      const weak = (at: number) => ({ ...strum(at, dm()), rise }) as Heard;
      expect(quiz(weak(1))).toEqual([]);
      expect(setup(weak(1), weak(3))).toEqual([]);
    }
    expect(quiz({ ...strum(1, dm()), source: 'sustain', rise: undefined } as Heard)).toEqual([]);
  });
});
