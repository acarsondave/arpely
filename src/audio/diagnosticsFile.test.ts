import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.resetModules();
});
afterEach(() => vi.unstubAllGlobals());

// A sitting stored before the onset column has 4 values a frame and no frames.w; its noise must still read right.
it('summarises the noise of a stored drill from before the onset column', async () => {
  const { saveSession } = await import('./diagnosticsStore');
  const { diagnosticsFile } = await import('./diagnosticsFile');
  // [ms, rms dB x10, floor dB x10, flags]: input from -49 to -40 dB over a -60 dB floor, a strike flag now and then.
  const data = Array.from({ length: 100 }, (_, i) => [i * 20, -400 - 10 * (i % 10), -600, i % 10 ? 0 : 1]).flat();
  const drill = { kind: 'chords', targets: ['G'], marks: [], frames: { hopMs: 20, dropped: 0, data }, strums: [], strumsDropped: 0 };
  await saveSession({ id: 1, bytes: 10, start: 1, end: 2, drills: [drill] });
  const [d] = JSON.parse((await diagnosticsFile(new Date())) ?? 'null').sessions[0].drills;
  expect(d.frames).toEqual({ hopMs: 20, dropped: 0, data });
  expect(d.noise).toEqual({ floorDb: { min: -60, p50: -60, p90: -60, max: -60 }, rmsDb: { p10: -48, p50: -44, p90: -40 } });
});
