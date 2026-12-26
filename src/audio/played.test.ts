import { describe, expect, it } from 'vitest';
import { ChordCounter, type Call } from './changes';
import type { Heard } from './heard';
import { isPlayed } from './played';

/** A named strum with the given notes sounding (their strengths), the noise among them and its level above the room. */
const heard = (at: number, chord: string, act: number[], { noise = 0.3, snr = 25, rise = 3, source = 'strike' as Heard['source'] } = {}) =>
  ({ at, chord, source, rise, detail: { ev: { act, noiseShare: noise, snrDb: snr }, verdicts: [] } }) as unknown as Heard;
const STRUM = [1, 0.9, 0.8, 0.7, 0.5];
const VOICE = [1, 0.2, 0.1, 0.1];
/** Notes with this share of the sound outside the loudest one, in no noise. */
const others = (share: number) => [1 - share, share];
const play = (c: ChordCounter, all: Heard[]): Call[] => all.map((h) => c.hear(h));

describe('isPlayed', () => {
  it('takes a strum, and not a voice, breath or silence', () => {
    expect(isPlayed(heard(1, 'G', STRUM))).toBe(true);
    expect(isPlayed(heard(1, 'G', VOICE))).toBe(false);
    expect(isPlayed(heard(1, 'G', STRUM, { noise: 0.7 }))).toBe(false);
    expect(isPlayed(heard(1, 'G', []))).toBe(false);
  });

  it('draws the line at 0.3 of the sound, 6 dB and a jump of 5', () => {
    const near = (share: number, o = {}) => isPlayed(heard(1, 'G', others(share), { noise: 0, ...o }));
    expect([near(0.29), near(0.31)]).toEqual([false, true]);
    expect([near(0.2, { rise: 4.9 }), near(0.2, { rise: 5 })]).toEqual([false, true]);
    expect([near(0.4, { source: 'sustain', snr: 6 }), near(0.4, { source: 'sustain', snr: 6.1 })]).toEqual([false, true]);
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

  it("counts a refused strum's ring only if it was heard as the chord asked for, and never lifts an earlier refusal", () => {
    const ring = (at: number, chord: string) => heard(at, chord, STRUM, { source: 'sustain' });
    const after = (first: Heard[], matching?: 'strict') => {
      const c = new ChordCounter(['A', 'D'], 'changes', matching);
      return play(c, [heard(1, 'A', STRUM), ...first, ring(3.4, 'D')]).at(-1);
    };
    const noisy = (chord: string) => heard(3, chord, STRUM, { noise: 0.7 });
    expect(after([noisy('D')])).toBe('changed');
    expect(after([noisy('A')])).toBe('changed');
    expect(after([noisy('Dm')])).toBe('ignored');
    // A Dm strum, whose ring swells and is named D.
    for (const matching of [undefined, 'strict'] as const) expect(after([heard(2, 'Dm', STRUM), { ...noisy('D'), rise: 1 }], matching)).toBe('ignored');
    expect(after([noisy('D')], 'strict')).toBe('changed');
    expect(after([{ ...noisy('D'), grade: 'partial' }], 'strict')).toBe('ignored');
  });
});
