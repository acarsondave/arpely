import { describe, expect, it } from 'vitest';
import { IN_TIME_MS, REPORT_SEC, StrumEar, tallyStrum, type TimingTally } from './groove';
import { BEAT, BLOCK, SR, feed, take } from './groove.fixture';

describe('StrumEar', () => {
  /** A strum on each beat, `offsets` ms off it; what the ear hears where `live` says the mic is on. The ear needs 0.12 s before its first strum. */
  const offsets = [0, 12, -25, 40, -8, 3];
  const LATENCY = 0.2;
  const at = (k: number) => k * BEAT + LATENCY + (offsets[k] ?? 0) / 1000;
  function heard({ live = () => true, ...sound }: { live?: (at: number) => boolean; strumGain?: number; clickGain?: number; noiseGain?: number } = {}) {
    const mic = take({ beats: offsets.length, latency: LATENCY, clickGain: 0.5, noiseGain: 0.002, strums: (k) => offsets[k] ?? null, ...sound });
    const ear = new StrumEar(SR);
    const strums: number[] = [];
    feed(mic, (b, t) => (live(t) ? strums.push(...ear.push(b, t)) : undefined));
    return strums;
  }
  /** Within half the in-time band: the ear takes a spectrum every 11 ms. */
  function expectAt(strums: number[], want: number[]) {
    expect(strums).toHaveLength(want.length);
    strums.forEach((t, i) => expect(Math.abs(t - (want[i] ?? 0))).toBeLessThan(0.015));
  }

  it('hears each strum at its time and not the click', () => {
    expectAt(heard(), offsets.map((_, k) => at(k)));
  });

  it('hears a guitar 20 dB under the click, on a mic too quiet for a level floor', () => {
    expectAt(heard({ strumGain: 0.003, clickGain: 0.05, noiseGain: 0.00003 }), offsets.map((_, k) => at(k)));
  });

  it('hears no strum on the click when nobody plays, however loud it is', () => {
    const mic = take({ beats: 40, latency: LATENCY, clickGain: 1.5, noiseGain: 0.0003 });
    const ear = new StrumEar(SR);
    const tally: TimingTally = { hits: new Map(), offsets: [] };
    feed(mic, (b, t) => ear.push(b, t).forEach((s) => tallyStrum(tally, s - LATENCY, 0, BEAT)));
    expect([...tally.hits.values()].filter((ms) => Math.abs(ms) <= IN_TIME_MS)).toEqual([]);
  });

  it('keeps strums on the clock after a gap in the mic (pause, throttled tab)', () => {
    // The strum on beat 3 falls in the gap and is never heard.
    expectAt(heard({ live: (t) => t < 1.8 || t >= 3 }), [0, 1, 2, 4, 5].map(at));
  });

  it('reports a strum before its click can be called missed', () => {
    const mic = take({ beats: 6, latency: LATENCY, clickGain: 0.5, noiseGain: 0.002, strums: () => 0 });
    const ear = new StrumEar(SR);
    const delays: number[] = [];
    feed(mic, (b, t) => delays.push(...ear.push(b, t).map((s) => t + BLOCK / SR - s)));
    expect(delays).toHaveLength(6);
    expect(Math.max(...delays)).toBeLessThan(REPORT_SEC);
  });
});
