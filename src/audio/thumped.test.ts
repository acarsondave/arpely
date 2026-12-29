import { targetFromName } from 'ear-engine';
import { describe, expect, it } from 'vitest';
import { ChordCounter } from './changes';
import type { Heard } from './chordHearer';

const RATE = 11025;
const STRINGS = (targetFromName('Am').voicing ?? []).map((midi, string) => ({ string, midi, status: 'ok', presence: 1 }));

/** 0.2 s of an Am, `after` seconds into a strum, with one more note at `extra` that loses `fade` dB in each tenth of a second. */
function am(at: number, source: 'strike' | 'sustain', chord: string | null, after: number, extra: number, fade: number, rise = 20): Heard {
  const tone = (note: number, i: number) => Math.sin((2 * Math.PI * 440 * 2 ** ((note - 69) / 12) * i) / RATE);
  const seg = Float32Array.from({ length: RATE / 5 }, (_, i) => STRINGS.reduce((sum, s) => sum + tone(s.midi, i), 10 ** ((-fade * (after + i / RATE)) / 2) * tone(extra, i)) / 10);
  const ev = { seg, fs: RATE, tuneCents: 0, act: [1, 1, 1], noiseShare: 0, snrDb: 30 };
  return { at, chord, source, grade: 'clean', rise, detail: { ev, verdicts: [['Am', { strings: STRINGS }]] } } as unknown as Heard;
}

const [F, B] = [53, 47];
const C: Heard = { at: 1, chord: 'C', source: 'strike' };
const calls = (...heard: Heard[]) => {
  const c = new ChordCounter(['C', 'Am']);
  return heard.map((h) => c.hear(h));
};

describe('a strum spoiled by its thump', () => {
  it('counts from the ring right after it', () => {
    expect(calls(C, am(2, 'strike', null, 0, F, 2), am(2.2, 'sustain', 'Am', 0.2, F, 2))).toEqual(['opened', 'ignored', 'changed']);
  });

  it('counts nothing when the wrong note rings on, or the ring comes late', () => {
    for (const note of [F, B]) expect(calls(C, am(2, 'strike', null, 0, note, 0.2), am(2.2, 'sustain', 'Am', 0.2, note, 0.2)).at(-1)).toBe('ignored');
    expect(calls(C, am(2, 'strike', null, 0, F, 2), am(2.6, 'sustain', 'Am', 0.6, F, 2)).at(-1)).toBe('ignored');
  });

  it('answers only for the last strum, and only for one with an attack', () => {
    const [thump, ring] = [am(2, 'strike', null, 0, F, 2), am(2.2, 'sustain', 'Am', 0.2, F, 2)];
    expect(calls(C, thump, { at: 2.1, chord: 'D', source: 'strike' }, ring)).toEqual(['opened', 'ignored', 'wrong', 'ignored']);
    expect(calls(C, am(2, 'strike', null, 0, F, 2, 0.5), ring).at(-1)).toBe('ignored');
  });

  it('takes a swell for part of the strum before it, and every part has to be free of wrong notes', () => {
    const swell = am(2.2, 'strike', null, 0.2, F, 2, 0.9);
    const ring = am(2.4, 'sustain', 'Am', 0.4, F, 2);
    expect(calls(C, am(2, 'strike', null, 0, F, 2), swell, ring).at(-1)).toBe('changed');
    expect(calls(C, am(2, 'strike', null, 0, B, 0.2), swell, am(2.4, 'sustain', 'Am', 0.4, B, 0.2)).at(-1)).toBe('ignored');
    expect(calls(C, { at: 2, chord: 'D', source: 'strike' }, swell, ring).at(-1)).toBe('ignored');
  });
});
