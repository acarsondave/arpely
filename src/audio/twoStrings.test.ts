import { targetFromName } from 'ear-engine';
import { describe, expect, it } from 'vitest';
import { StruckChords } from './chordAnswer';
import type { Heard } from './chordHearer';
import { onlyTwoStrings } from './twoStrings';

const RATE = 11025;

/** The strings at `notes` ringing together, their overtones fading as a plucked string's do, as heard for `chord` with a capo at `capo`. */
function heard(chord: string, notes: number[], capo = 0): Heard {
  const seg = Float32Array.from({ length: 2000 }, (_, i) => {
    let v = 0;
    for (const note of notes) for (let k = 1; k <= 8; k++) v += Math.sin((2 * Math.PI * k * 440 * 2 ** ((note + capo - 69) / 12) * i) / RATE + note * k) / k ** 2;
    return v / 10;
  });
  const strings = (targetFromName(chord, { capo }).voicing ?? []).map((midi, string) => ({ string, midi, status: 'ok', presence: 1 }));
  return { at: 1, chord, source: 'strike', grade: 'partial', rang: 3, rise: 20, detail: { ev: { seg, fs: RATE, tuneCents: 0 }, verdicts: [[chord, { strings }]] } } as unknown as Heard;
}

describe('two strings heard as a chord', () => {
  it.each([0, 2, 5])('refuses open pairs without one of its notes, capo %i', (capo) => {
    for (const [chord, pair] of [['G', [50, 59]], ['G', [50, 55]], ['Em', [45, 59]]] as const) {
      expect(onlyTwoStrings({ ...heard(chord, [...pair], capo), source: 'sustain' })).toBe(true);
      expect(new StruckChords().take(heard(chord, [...pair], capo))).toBeNull();
    }
  });

  it.each([0, 2, 5])('takes the chord whole and with strings muted, capo %i', (capo) => {
    for (const notes of [[43, 47, 50, 55, 59, 67], [43, 50, 55, 59, 67], [47, 50, 55, 59], [43, 47, 50]]) expect(new StruckChords().take(heard('G', notes, capo))).toBe('G');
    // The G string is the F shape's only A. Five strings still ring.
    expect(new StruckChords().take(heard('F', [41, 48, 53, 60, 65], capo))).toBe('F');
  });

  it.each([0, 2, 5])('refuses a chord two strings make of overtones, and takes it with a third string, capo %i', (capo) => {
    // Low E's overtones are the B and the high E. A real B string adds an F sharp that low E hardly has.
    expect(new StruckChords().take(heard('Em', [40, 55], capo))).toBeNull();
    expect(new StruckChords().take(heard('Em', [40, 55, 59], capo))).toBe('Em');
    expect(new StruckChords().take(heard('Em', [40, 55, 59, 64], capo))).toBe('Em');
    // Noise two strings can't make: a rough attack may hide a string that was played.
    expect(onlyTwoStrings(heard('Em', [40, 55, 49.5, 61.5], capo))).toBe(false);
    // The ring has lost those overtones, so there it says nothing.
    expect(onlyTwoStrings({ ...heard('Em', [40, 55], capo), source: 'sustain' })).toBe(false);
  });
});
