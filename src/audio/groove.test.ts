import { describe, expect, it } from 'vitest';
import { ClickEar, DEAF_AFTER, beyondLuck, inTimePercent, tallyStrum, type TimingTally } from './groove';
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

  it('finds the click itself in a quiet room, not a lag beside it where the click still agrees with itself', () => {
    for (const latency of [0.03, 0.05, 0.137]) {
      const mic = take({ beats: DEAF_AFTER, latency, clickGain: 0.15, noiseGain: 0.0005, strums: (k) => ((k * 13) % 41) + 15 });
      expect(Math.abs((hear(mic, DEAF_AFTER).latency ?? 0) - latency)).toBeLessThan(0.001);
    }
  });

  it('does not mistake strums on the beat for the click when the click never reaches the mic', () => {
    const mic = take({ beats: DEAF_AFTER, latency: 0.08, clickGain: 0, noiseGain: 0.02, strums: (k) => ((k * 13) % 41) - 20 });
    const ear = hear(mic, DEAF_AFTER);
    expect(ear.latency).toBeNull();
    expect(ear.deaf).toBe(true);
  });

  // Each further click is another chance for a lucky match: these four fool the ear by the minute if late finds need no more proof.
  it.each([10, 14, 16, 18])('does not come to mistake them later in the take either (%d)', (n) => {
    const mic = take({ beats: 80, latency: 0.08, clickGain: 0, noiseGain: 0.02, strums: (k) => ((k * k * n) % 41) - 20 });
    expect(hear(mic, 80).latency).toBeNull();
  });

  it('still finds a very quiet click late in the take', () => {
    const mic = take({ beats: 64, latency: 0.137, clickGain: 0.01, noiseGain: 0.02, strums: (k) => ((k * 13) % 41) - 20 });
    expect(hear(mic, 64).latency).toBeCloseTo(0.137, 2);
  });
});

describe('ClickEar in headphones', () => {
  const doubting = (mic: Float32Array, beats: number) => {
    const ear = new ClickEar(SR, BEAT, { doubt: true });
    expect(ear.deaf).toBe(true);
    for (let k = 0; k < beats; k++) ear.expect(k * BEAT);
    feed(mic, (b, at) => ear.push(b, at));
    return ear.latency;
  };

  it('keeps nobody waiting, and still finds the click where the sound comes from a speaker after all', () => {
    expect(doubting(take({ beats: 40, latency: 0.137, clickGain: 0.15, noiseGain: 0.0005, strums: (k) => ((k * 13) % 41) - 20 }), 40)).toBeCloseTo(0.137, 2);
    expect(doubting(take({ beats: 40, latency: 0.08, clickGain: 0, noiseGain: 0.02, strums: (k) => ((k * 13) % 41) - 20 }), 40)).toBeNull();
  });
});

describe('inTimePercent', () => {
  const tally = (offsets: (number | null)[]): TimingTally => {
    const t: TimingTally = { hits: new Map(), offsets: [] };
    offsets.forEach((ms, k) => ms !== null && tallyStrum(t, k * BEAT + ms / 1000, 0, BEAT));
    return t;
  };

  it('counts a skipped click against the take', () => {
    expect(inTimePercent(tally([0, 10, -20, null, 5, 50, 0, 0, 0, 0]), 9, BEAT)).toBe(80);
  });

  it('counts a strum heard before its click is due, never over 100', () => {
    expect(inTimePercent(tally([0, 0, 0, 0, 0, 0, 0, 0, -20]), 7, BEAT)).toBe(100);
    expect(inTimePercent(tally([0, 0, 0, 0, 0, 0, 0, null, -20]), 7, BEAT)).toBe(89);
  });

  it('withholds a score from too few strums', () => {
    expect(inTimePercent(tally([0, 0, 0]), 9, BEAT)).toBeNull();
  });
});

describe('beyondLuck', () => {
  const STEP = 0.333; // eighths at 90 bpm
  it('credits nothing to sound spread evenly round the click', () => {
    expect(beyondLuck(Array.from({ length: 333 }, (_, i) => ((i * 61) % 333) - 166), STEP)).toBeLessThan(0.05);
  });

  it('credits playing with the click in full, late as it may be, and eighths on a click a beat', () => {
    const jitter = (i: number) => ((i * 13) % 31) - 15;
    expect(beyondLuck(Array.from({ length: 60 }, (_, i) => jitter(i) + 45), STEP)).toBe(1);
    expect(beyondLuck(Array.from({ length: 60 }, (_, i) => jitter(i) + (i % 2 ? 330 : 0)), 0.667)).toBe(1);
  });
});
