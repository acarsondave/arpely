import { expect, it } from 'vitest';
import { clickWave } from './click';

// ClickEar listens for whatever clickWave returns, and groove.test.ts builds its mic from it too, so a changed
// shape can pass there. The samples below were worked from the formula outside the app.
it('the timing click keeps its shape', () => {
  const quiet = clickWave(48000);
  const accent = clickWave(48000, true);
  expect(quiet).toHaveLength(1440);
  for (const [i, v] of [[12, -0.06367], [48, -0.27365], [100, 0.23457], [600, -0.03424], [1439, -0.00153]] as const) {
    expect(quiet[i]).toBeCloseTo(v, 4);
    expect(accent[i]).toBeCloseTo((v * 0.9) / 0.55, 4);
  }
});
