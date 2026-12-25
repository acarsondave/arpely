import { beforeEach, expect, it, vi } from 'vitest';

/* Storage under the store, held open so each test decides when a read or a save lands. */
const disk = vi.hoisted(() => {
  type Pending = { resolve: (v?: unknown) => void; reject: (e: unknown) => void };
  const reads: Pending[] = [];
  const writes: Pending[] = [];
  const later = (q: Pending[]) => new Promise((resolve, reject) => void q.push({ resolve, reject }));
  return { reads, writes, getPref: vi.fn(() => later(reads)), setPref: vi.fn(() => later(writes)) };
});
vi.mock('../store/prefs', () => ({ getPref: disk.getPref, setPref: disk.setPref }));

beforeEach(() => {
  disk.reads.length = 0;
  disk.writes.length = 0;
  vi.resetModules();
});

const tick = () => new Promise((r) => setTimeout(r, 0));

it('keeps a choice made before the stored value was read', async () => {
  const { coachVoice } = await import('./coachVoice');
  const ready = coachVoice.ready();
  const saved = coachVoice.set(false);
  // The read was queued first and answers with what was stored before the choice.
  disk.reads[0]?.resolve(true);
  await ready;
  expect(coachVoice.get()).toBe(false);
  disk.writes[0]?.resolve();
  await saved;
  expect(coachVoice.get()).toBe(false);
});

it('puts the stored value back when a save fails, but not over a newer choice', async () => {
  const { qualityPref } = await import('./camera');
  const ready = qualityPref.ready();
  disk.reads[0]?.resolve('1080p');
  await ready;
  expect(qualityPref.get()).toBe('1080p');

  const failed = qualityPref.set('720p');
  disk.writes[0]?.reject(new Error('full'));
  await expect(failed).rejects.toThrow('full');
  expect(qualityPref.get()).toBe('1080p');

  // An older save failing after a newer one was made leaves the newer one on screen.
  const older = qualityPref.set('1080p');
  const newer = qualityPref.set('720p');
  disk.writes[1]?.reject(new Error('full'));
  await expect(older).rejects.toThrow('full');
  expect(qualityPref.get()).toBe('720p');
  disk.writes[2]?.resolve();
  await newer;
});

it('a failed save before the read lands shows what storage holds once it does', async () => {
  const { coachVoice } = await import('./coachVoice');
  void coachVoice.ready();
  const failed = coachVoice.set(true);
  disk.reads[0]?.resolve(false);
  await tick();
  disk.writes[0]?.reject(new Error('blocked'));
  await expect(failed).rejects.toThrow('blocked');
  expect(coachVoice.get()).toBe(false);
});

it('cleans what storage hands back', async () => {
  const { qualityPref } = await import('./camera');
  const ready = qualityPref.ready();
  disk.reads[0]?.resolve('4k');
  expect(await ready).toBe('720p');
});

it('ignores a first read that answers after a save has landed', async () => {
  const { coachVoice } = await import('./coachVoice');
  const ready = coachVoice.ready();
  const saved = coachVoice.set(false);
  disk.writes[0]?.resolve();
  await saved;
  disk.reads[0]?.resolve(true);
  await ready;
  expect(coachVoice.get()).toBe(false);
});

it('shows a save that landed after a newer one failed', async () => {
  const { qualityPref } = await import('./camera');
  const first = qualityPref.set('1080p');
  const second = qualityPref.set('720p');
  disk.writes[1]?.reject(new Error('full'));
  await expect(second).rejects.toThrow('full');
  disk.writes[0]?.resolve();
  await first;
  expect(qualityPref.get()).toBe('1080p');
});

it('counts a read as answered when it fails, so nothing waits on storage for ever', async () => {
  const { coachVoice } = await import('./coachVoice');
  const ready = coachVoice.ready();
  expect(coachVoice.isKnown()).toBe(false);
  disk.reads[0]?.reject(new Error('blocked'));
  await ready;
  expect(coachVoice.isKnown()).toBe(true);
  expect(coachVoice.get()).toBe(true);
});
