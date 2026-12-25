import { describe, expect, it } from 'vitest';
import { InputAnalysis, type PitchListener } from './analysis';

const RATE = 48000;
const BLOCK = 512;

describe('the string feed', () => {
  it('follows one string to the end of its ring for string listeners, and leaves the pitch listeners their own frames', () => {
    // A low E 60 cents flat through a microphone with no bass, its partials dying at their own pace. What is left is the third: a B.
    const hz = 82.407 * 2 ** (-60 / 1200);
    const ring = Float32Array.from({ length: 3 * RATE }, (_, i) => {
      const t = i / RATE;
      return t < 0.3 ? 0 : 0.05 * [0.1, 0.5, 1, 0.7, 0.5, 0.3].reduce((sum, level, k) => sum + level * Math.exp((-(t - 0.3) * (k === 2 ? 1 : 3 + k)) / 1.5) * Math.sin(2 * Math.PI * hz * (k + 1) * t), 0);
    });
    const strings: number[] = [];
    const pitches = new Set<PitchListener>();
    const analysis = new InputAnalysis(RATE, pitches, new Set(), new Set<PitchListener>([(f) => f.midiFloat !== null && strings.push(f.midiFloat)]));
    let own = 0;
    for (let i = 0; i + BLOCK <= ring.length; i += BLOCK) {
      if (i > ring.length / 2 && pitches.size === 0) pitches.add(() => own++);
      analysis.push(ring.subarray(i, i + BLOCK), i / RATE);
    }
    expect(strings.length).toBeGreaterThan(200);
    strings.forEach((midi) => expect(Math.abs(midi - 39.4)).toBeLessThan(0.05));
    expect(own).toBeGreaterThan(50);
  });
});
