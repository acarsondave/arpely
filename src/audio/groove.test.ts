import { describe, expect, it } from 'vitest';
import { ClickEar, DEAF_AFTER, inTimePercent, tallyStrum, type TimingTally } from './groove';
import { BEAT, SR, feed, take } from './groove.fixture';

function hear(mic: Float32Array, beats: number) {
  const ear = new ClickEar(SR, BEAT);
  for (let k = 0; k < beats; k++) ear.expect(k * BEAT);
  feed(mic, (b, at) => ear.push(b, at));
  return ear;
}

describe('ClickEar', () => {
  it('finds the latency of a quiet click under room noise and strums', () => {
    const mic = take({ beats: DEAF_AFTER, latency: 0.137, clickGain: 0.04, noiseGain: 0.02, strums: (k) => ((k * 13) % 41) - 20 });
    const ear = hear(mic, DEAF_AFTER);
    expect(ear.latency).not.toBeNull();
    // A tenth of the in-time band: finer than any offset the drill shows.
    expect(Math.abs((ear.latency ?? 0) - 0.137)).toBeLessThan(0.003);
  });

  it('does not mistake strums on the beat for the click when the click never reaches the mic', () => {
    const mic = take({ beats: DEAF_AFTER, latency: 0.08, clickGain: 0, noiseGain: 0.02, strums: (k) => ((k * 13) % 41) - 20 });
    const ear = hear(mic, DEAF_AFTER);
    expect(ear.latency).toBeNull();
    expect(ear.deaf).toBe(true);
  });
});

describe('inTimePercent', () => {
  const tally = (offsets: (number | null)[]): TimingTally => {
    const t: TimingTally = { hits: new Map() };
    offsets.forEach((ms, k) => ms !== null && tallyStrum(t, k * BEAT + ms / 1000, 0, BEAT));
    return t;
  };

  it('counts a skipped click against the take', () => {
    expect(inTimePercent(tally([0, 10, -20, null, 5, 50, 0, 0, 0, 0]), 9)).toBe(80);
  });

  it('counts a strum heard before its click is due, never over 100', () => {
    expect(inTimePercent(tally([0, 0, 0, 0, 0, 0, 0, 0, -20]), 7)).toBe(100);
    expect(inTimePercent(tally([0, 0, 0, 0, 0, 0, 0, null, -20]), 7)).toBe(89);
  });

  it('withholds a score from too few strums', () => {
    expect(inTimePercent(tally([0, 0, 0]), 9)).toBeNull();
  });
});
