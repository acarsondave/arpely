import { expect, it, vi } from 'vitest';
import { PitchRuns } from './pitchRecord';

it('folds the readings of one held note into one row, and drops a stray one', () => {
  const event = vi.fn();
  const runs = new PitchRuns();
  const hear = (t: number, midiFloat: number | null, crowded = false) => runs.push({ t, midiFloat, crowded } as Parameters<PitchRuns['push']>[0], { event });
  // Tuned up from 39.6 to 40 in small steps, a stray reading, then several strings at once.
  [39.6, 39.7, 39.85, 40].forEach((m, i) => hear(i * 0.05, m));
  hear(0.2, 52);
  hear(0.25, null, true);
  hear(0.4, null, true);
  hear(0.45, null);
  expect(event.mock.calls.map(([e]) => e as unknown)).toEqual([
    { kind: 'pitch', from: 39.6, to: 40, ms: 150 },
    { kind: 'pitch', from: null, to: null, ms: 150 },
  ]);
});
