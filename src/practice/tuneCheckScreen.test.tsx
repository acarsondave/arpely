// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { rereads } from '../store/db';
import { tunerPrefs } from '../app/tunerPrefs';
import type { HeardPitch } from '../audio/pitch';
import { TuneCheck } from './TuneCheck';

const io = vi.hoisted(() => ({ prefs: {} as Record<string, unknown>, broken: '', hear: undefined as ((p: HeardPitch) => void) | undefined }));
vi.mock('../audio/pitch', () => ({ usePitchFrames: (listening: boolean, onPitch: (p: HeardPitch) => void) => void (io.hear = listening ? onPitch : undefined) }));
vi.mock('../store/prefs', async (real) => ({ ...(await real<object>()), getPref: (key: string) => (key === io.broken ? Promise.reject(new Error('no storage')) : Promise.resolve(io.prefs[key])), setPref: () => Promise.resolve() }));
vi.mock('../app/shortcuts', () => ({ useShortcuts: () => undefined }));
vi.mock('./drill', () => ({ DrillMeter: () => null }));

const OPEN = [40, 45, 50, 55, 59, 64];
const noop = () => undefined;
let view: ReturnType<typeof mount>;
const sr = () => view.el.querySelector('[role="status"]')?.textContent ?? '';

const settled = () => act(() => new Promise<void>((done) => setTimeout(done)));
const tune = vi.fn();
const open = async (capo?: number, tuning?: string) => {
  io.prefs = { capo, tuning };
  // The settings stay in memory between tests, so they are read again as after a sync.
  rereads.forEach((reread) => reread());
  await settled();
  view = mount(<TuneCheck onStart={noop} onTune={tune} onClose={noop} />);
  await settled();
};
/** One pluck per string, as the microphone hears it. */
const pluckAll = (cents: number[], up: number) =>
  OPEN.forEach((midi, i) => {
    for (let t = 0; t <= 0.6; t += 0.05) act(() => io.hear?.({ midiFloat: midi + up + (cents[i] ?? 0) / 100, crowded: false, t: i + t }));
    act(() => io.hear?.({ midiFloat: null, crowded: false, t: i + 0.7 }));
  });

afterEach(() => {
  view.unmount();
  io.broken = '';
  tune.mockClear();
});

it('measures the strings where the capo puts them, and says which fret it expects', async () => {
  await open(2);
  expect(sr()).toContain('Capo on fret 2.');
  expect(view.el.textContent).toContain('Capo on fret 2');
  pluckAll([0, 0, 0, 0, 0, 0], 2);
  expect(sr()).toBe('All six in tune.');
});

it('sends a player to the tuner with the capo off, because the tuner reads open strings', async () => {
  await open(2);
  pluckAll([0, 0, -30, 0, 0, 0], 2);
  expect(sr()).toMatch(/flat\. Take the capo off to tune\.$/);
});

it('says nothing about a capo when there is none', async () => {
  await open();
  expect(sr()).not.toContain('apo');
  pluckAll([0, 0, -30, 0, 0, 0], 0);
  expect(sr()).not.toContain('apo');
});

it('checks a guitar tuned down as a whole in its own tuning', async () => {
  await open(undefined, 'Half step down');
  expect(sr()).toBe('Play the low E♭ string. Half step down.');
  pluckAll([0, 0, 0, 0, 0, 0], -1);
  expect(sr()).toBe('All six in tune.');
});

it('keeps to that tuning when the last check cannot be read, as the drill will', async () => {
  io.broken = 'tuneCheck';
  await open(undefined, 'Half step down');
  expect(sr()).toBe('Play the low E♭ string. Half step down.');
});

it('still names the tuning over a string that is off', async () => {
  await open(undefined, 'Half step down');
  pluckAll([100, 100, 100, 100, 100, 100], -1); // The guitar is in standard, and the tuner's setting was forgotten.
  expect(sr()).toMatch(/sharp\. Half step down\.$/);
});

it('asks a guitar in Drop D for standard, and opens the tuner on it', async () => {
  await open(undefined, 'Drop D');
  expect(sr()).toBe('Play the low E string. Standard tuning.');
  for (let t = 0; t <= 0.6; t += 0.05) act(() => io.hear?.({ midiFloat: 38, crowded: false, t }));
  expect(sr()).toContain('Hearing D.');
  act(() => [...view.el.querySelectorAll('button')].find((b) => b.textContent?.includes('Tune now'))?.click());
  expect(tune).toHaveBeenCalledOnce();
  expect((await tunerPrefs()).tuning.name).toBe('Standard');
});
