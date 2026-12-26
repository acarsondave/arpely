import { describe, expect, it } from 'vitest';
import { ChordCounter, type Call } from './changes';
import type { Heard } from './heard';
import { isPlayed } from './played';

/** A named strum with the given notes sounding (their strengths), the noise among them and its level above the room. */
const heard = (at: number, chord: string, act: number[], { noise = 0.3, snr = 25, rise = 3, source = 'strike' as Heard['source'] } = {}) =>
  ({ at, chord, source, rise, detail: { ev: { act, noiseShare: noise, snrDb: snr }, verdicts: [] } }) as unknown as Heard;
const STRUM = [1, 0.9, 0.8, 0.7, 0.5];
const VOICE = [1, 0.2, 0.1, 0.1];
const play = (c: ChordCounter, all: Heard[]): Call[] => all.map((h) => c.hear(h));

describe('isPlayed', () => {
  it('takes a strum, and not a voice, breath or silence', () => {
    expect(isPlayed(heard(1, 'G', STRUM))).toBe(true);
    expect(isPlayed(heard(1, 'G', VOICE))).toBe(false);
    expect(isPlayed(heard(1, 'G', STRUM, { noise: 0.7 }))).toBe(false);
    expect(isPlayed(heard(1, 'G', []))).toBe(false);
  });

  it('takes a strike that jumped as a strum does, though a phone heard mostly one string; a ring has no such jump', () => {
    expect(isPlayed(heard(1, 'G', VOICE, { rise: 9 }))).toBe(true);
    expect(isPlayed(heard(1, 'G', VOICE, { rise: 9, source: 'sustain' }))).toBe(false);
  });

  it('takes a ring only while it stands above the room, and a quiet strike all the same', () => {
    expect(isPlayed(heard(1, 'G', STRUM, { snr: 3, source: 'sustain' }))).toBe(false);
    expect(isPlayed(heard(1, 'G', STRUM, { snr: 12, source: 'sustain' }))).toBe(true);
    expect(isPlayed(heard(1, 'G', STRUM, { snr: 3 }))).toBe(true);
  });
});

describe('a chord drill with people talking', () => {
  it('neither opens, counts nor calls wrong what a voice was named as', () => {
    const c = new ChordCounter(['G', 'D']);
    expect(play(c, [heard(1, 'G', VOICE), heard(2, 'D', VOICE), heard(3, 'Am', VOICE)])).toEqual(['ignored', 'ignored', 'ignored']);
    expect(c.target).toBe('G');
    expect(play(c, [heard(4, 'G', STRUM), heard(5, 'D', VOICE), heard(6, 'D', STRUM)])).toEqual(['opened', 'ignored', 'changed']);
    const clean = new ChordCounter(['G'], 'clean');
    expect(play(clean, [heard(1, 'G', VOICE), heard(2, 'G', STRUM)])).toEqual(['ignored', 'clean']);
  });

  it('counts no change when the last of a ring is named as the other chord', () => {
    const c = new ChordCounter(['C', 'Am']);
    expect(play(c, [heard(1, 'C', STRUM), heard(2.7, 'Am', STRUM, { snr: 2, source: 'sustain' })])).toEqual(['opened', 'ignored']);
    expect(c.count).toBe(0);
  });

  it("holds a noisy strum's ring to the strum: another chord's never counts, the one asked for can", () => {
    const ring = (chord: string) => heard(3.4, chord, STRUM, { source: 'sustain' });
    const c = new ChordCounter(['D', 'A']);
    c.hear(heard(1, 'A', STRUM));
    expect(play(c, [heard(3, 'Dm', STRUM, { noise: 0.7 }), ring('D')])).toEqual(['ignored', 'ignored']);
    expect(play(c, [heard(5, 'D', STRUM, { noise: 0.7 }), ring('D')])).toEqual(['ignored', 'changed']);
  });
});
