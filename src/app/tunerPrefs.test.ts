import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => {
  // A fresh device, and a fresh copy of the tuner's store (it caches its first read).
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.resetModules();
});

// Imported fresh each test, with the tuner's store, so both open the same new database.
const store = () => import('../store/prefs');
const saved = async () => {
  const { getPref } = await store();
  return [await getPref('tunerPrecise'), await getPref('tunerHeadstock')];
};

it('remembers precise cents and a 6 in line headstock, and defaults to tenths on 3 + 3', async () => {
  const { chooseHeadstock, chooseUnits } = await import('./tunerPrefs');
  expect(await saved()).toEqual([undefined, undefined]);
  chooseUnits('cents');
  chooseHeadstock('inline');
  await vi.waitFor(async () => expect(await saved()).toEqual([true, 'inline']));
  chooseUnits('tenths');
  chooseHeadstock('3+3');
  await vi.waitFor(async () => expect(await saved()).toEqual([false, '3+3']));
});

it('reads anything unknown back as the default instead of trusting it', async () => {
  const { setPref } = await store();
  await setPref('tunerHeadstock', 'banjo');
  await setPref('tunerPrecise', true);
  const { readTunerPrefs } = await import('./tunerPrefs');
  expect(await readTunerPrefs()).toMatchObject({ units: 'cents', headstock: '3+3' });
});

it('takes in what a sync brought, but never over a choice made meanwhile', async () => {
  const { setPref } = await store();
  const { rereads } = await import('../store/db');
  const { chooseTuning, tunerPrefs } = await import('./tunerPrefs');
  const { tuningNamed } = await import('../audio/tunings');
  expect((await tunerPrefs()).tuning.name).toBe('Standard');
  await setPref('tuning', 'Half step down');
  rereads.forEach((r) => r());
  await vi.waitFor(async () => expect((await tunerPrefs()).tuning.name).toBe('Half step down'));
  rereads.forEach((r) => r());
  chooseTuning(tuningNamed('Drop D'));
  await vi.waitFor(async () => expect(await (await store()).getPref('tuning')).toBe('Drop D'));
  expect((await tunerPrefs()).tuning.name).toBe('Drop D');
});
