import { PitchTracker, TRACKER_PRESETS } from 'ear-engine';
import { describe, expect, it } from 'vitest';
import { InputAnalysis, type PitchListener } from './analysis';

const RATE = 48000;
const BLOCK = 512;

describe('InputAnalysis', () => {
  it('times pitch frames on the context clock, however long the mic was on before and across a gap in the input', () => {
    let now = 0;
    const behind: number[] = [];
    const listeners = new Set<PitchListener>();
    const analysis = new InputAnalysis(RATE, listeners);
    const run = (seconds: number) => {
      for (const end = now + seconds; now < end; ) {
        const at = now;
        now += BLOCK / RATE;
        analysis.push(new Float32Array(BLOCK), at);
      }
    };
    run(20);
    listeners.add((f) => behind.push(now - f.time));
    run(1);
    // An interruption: the context's clock runs on while the worklet has no input to send.
    now += 5;
    run(1);
    expect(behind.length).toBeGreaterThan(150);
    // A frame's time is its middle, so each is half a frame older than the block that completed it.
    behind.forEach((sec) => expect(sec).toBeCloseTo(new PitchTracker({ ...TRACKER_PRESETS.guitar, sampleRate: RATE }).frameSize / 2 / RATE, 6));
  });
});
