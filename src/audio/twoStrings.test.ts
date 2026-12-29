import { targetFromName } from 'ear-engine';
import { describe, expect, it } from 'vitest';
import { StruckChords } from './chordAnswer';
import type { Heard } from './chordHearer';
import { onlyTwoStrings } from './twoStrings';

const RATE = 11025;

/** The strings at `notes` ringing together, as heard for `chord` with a capo at `capo`. */
function heard(chord: string, notes: number[], capo = 0): Heard {
  const seg = Float32Array.from({ length: 2000 }, (_, i) => {
    let v = 0;
    for (const note of notes) for (let k = 1; k <= 4; k++) v += Math.sin((2 * Math.PI * k * 440 * 2 ** ((note + capo - 69) / 12) * i) / RATE + note * k) / k;
    return v / 10;
  });
  const strings = (targetFromName(chord, { capo }).voicing ?? []).map((midi, string) => ({ string, midi, status: 'ok', presence: 1 }));
  return { at: 1, chord, source: 'strike', grade: 'partial', rang: 3, rise: 20, detail: { ev: { seg, fs: RATE, tuneCents: 0 }, verdicts: [[chord, { strings }]] } } as unknown as Heard;
}

describe('two strings heard as a chord', () => {
  it.each([0, 2, 5])('refuses open pairs without one of its notes, capo %i', (capo) => {
    for (const [chord, pair] of [['G', [50, 59]], ['G', [50, 55]], ['Em', [45, 59]]] as const) {
      expect(onlyTwoStrings(heard(chord, [...pair], capo))).toBe(true);
      expect(new StruckChords().take(heard(chord, [...pair], capo))).toBeNull();
    }
  });

  it.each([0, 2, 5])('takes the chord whole and with strings muted, capo %i', (capo) => {
    for (const notes of [[43, 47, 50, 55, 59, 67], [43, 50, 55, 59, 67], [47, 50, 55, 59], [43, 47, 50]]) expect(new StruckChords().take(heard('G', notes, capo))).toBe('G');
    // The G string is the F shape's only A. Five strings still ring.
    expect(new StruckChords().take(heard('F', [41, 48, 53, 60, 65], capo))).toBe('F');
  });
});
