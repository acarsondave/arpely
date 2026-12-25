// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import type { HeardPitch } from '../audio/pitch';
import { TuneCheck } from './TuneCheck';

const io = vi.hoisted(() => ({ prefs: {} as Record<string, unknown>, hear: undefined as ((p: HeardPitch) => void) | undefined }));
vi.mock('../audio/pitch', () => ({ usePitchFrames: (listening: boolean, onPitch: (p: HeardPitch) => void) => void (io.hear = listening ? onPitch : undefined) }));
vi.mock('../store/prefs', async (real) => ({ ...(await real<object>()), getPref: (key: string) => Promise.resolve(io.prefs[key]), setPref: () => Promise.resolve() }));
vi.mock('../app/shortcuts', () => ({ useShortcuts: () => undefined }));
vi.mock('./drill', () => ({ DrillMeter: () => null }));

const OPEN = [40, 45, 50, 55, 59, 64];
const noop = () => undefined;
let view: ReturnType<typeof mount>;
const sr = () => view.el.querySelector('[role="status"]')?.textContent ?? '';

const open = async (capo?: number) => {
  io.prefs = { capo };
  view = mount(<TuneCheck onStart={noop} onTune={noop} onClose={noop} />);
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};
/** One pluck per string, as the microphone hears it. */
const pluckAll = (cents: number[], up: number) =>
  OPEN.forEach((midi, i) => {
    for (let t = 0; t <= 0.6; t += 0.05) act(() => io.hear?.({ midiFloat: midi + up + (cents[i] ?? 0) / 100, crowded: false, t: i + t }));
    act(() => io.hear?.({ midiFloat: null, crowded: false, t: i + 0.7 }));
  });

afterEach(() => view.unmount());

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
