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
  const [d] = JSON.parse((await diagnosticsFile(new Date()))?.json ?? 'null').sessions[0].drills;
  expect(d.frames).toEqual({ hopMs: 20, dropped: 0, data });
  expect(d.noise).toEqual({ floorDb: { min: -60, p50: -60, p90: -60, max: -60 }, rmsDb: { p10: -48, p50: -44, p90: -40 } });
});

const row = (id: number, data: number[] = []) => ({ id, start: id, end: id, last: id, bytes: 10, drills: [{ kind: 'riff', frames: { hopMs: 20, w: 5, dropped: 0, data }, strums: [], strumsDropped: 0 }] });
const take = async () => {
  const file = await (await import('./diagnosticsFile')).diagnosticsFile(new Date(1000));
  return { ids: ((JSON.parse(file?.json ?? '{"sessions":[]}') as { sessions: { id: number }[] }).sessions.map((s) => s.id)), saved: file?.saved };
};
const stored = async () => (await (await import('./diagnosticsStore')).loadSessions()).map((s) => s.id).sort((a, b) => a - b);

it('starts after the last saved file, which stays until the next one is saved', async () => {
  const { saveSession } = await import('./diagnosticsStore');
  await saveSession(row(1));
  await saveSession(row(2));
  // Cancelled: nothing was saved, so nothing moves on.
  expect((await take()).ids).toEqual([1, 2]);
  const first = await take();
  await first.saved?.();
  // Nothing new since: the same sittings again, in case that file was lost.
  const again = await take();
  expect(again.ids).toEqual([1, 2]);
  await again.saved?.();
  expect(await stored()).toEqual([1, 2]);
  await saveSession(row(3));
  const second = await take();
  expect(second.ids).toEqual([3]);
  expect(await stored()).toEqual([1, 2, 3]);
  await second.saved?.();
  expect(await stored()).toEqual([3]);
});

it('keeps the sitting going on, and gives all of it again once more was played', async () => {
  const { beginDrill } = await import('./diagnostics');
  const spec = { kind: 'riff' as const, targets: [], pool: [], capo: null, epoch: 0, mic: null, settings: {} };
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(5000);
    beginDrill(spec).end('finish');
    const first = await take();
    // Played on while the share sheet was open: that part is in no file yet.
    vi.setSystemTime(6000);
    beginDrill(spec).end('finish');
    await first.saved?.();
    const file = await (await import('./diagnosticsFile')).diagnosticsFile(new Date());
    expect((JSON.parse(file?.json ?? '') as { sessions: { drills: unknown[] }[] }).sessions.map((s) => s.drills.length)).toEqual([2]);
    expect(await stored()).toEqual([5000]);
  } finally {
    vi.useRealTimers();
  }
});

it('doesn’t count a sitting as saved when it was cut to fit the file', async () => {
  const { saveSession, STORE_BYTES } = await import('./diagnosticsStore');
  // It was trimmed once already, while it was played: that must not hide the second cut.
  await saveSession({ ...row(1, Array<number>(STORE_BYTES / 4).fill(1000)), truncated: ['frames'] });
  await saveSession(row(2));
  const first = await take();
  expect(first.ids).toEqual([1, 2]);
  await first.saved?.();
  expect((await take()).ids).toEqual([1]);
});
