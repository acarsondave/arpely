// @vitest-environment happy-dom
import { act, useEffect } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import type { TempoRun } from '../store/tempoPrefs';
import { MetronomeView, useDrillTempo, type DrillTempo } from './metronome';

/** The prefs the hook reads and writes; `stall` makes the read never answer. */
const io = vi.hoisted(() => ({ stall: false, saved: [] as { key: string; value: unknown }[] }));
vi.mock('../store/prefs', async (orig) => ({
  ...(await orig<typeof import('../store/prefs')>()),
  getPref: () => (io.stall ? new Promise(() => undefined) : Promise.resolve(undefined)),
  setPref: (key: string, value: unknown) => {
    io.saved.push({ key, value });
    return Promise.resolve();
  },
}));

// The probe hands the hook's latest value out through a ref the test reads.
const seen: { current: DrillTempo | null } = { current: null };
function Probe({ startOn }: { startOn?: boolean }) {
  const t = useDrillTempo('d', 80, startOn);
  useEffect(() => void (seen.current = t));
  return null;
}
const tempo = new Proxy({} as DrillTempo, { get: (_, k) => (seen.current as unknown as Record<PropertyKey, unknown>)[k] });

const filed = () => io.saved.filter((s) => s.key === 'tempo').map((s) => (s.value as Record<string, TempoRun[]>).d);
const hear = (n: number) => act(() => Array.from({ length: n }, () => tempo.sounded()));

afterEach(() => {
  io.stall = false;
  io.saved = [];
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('plays at the starting tempo when the past runs never answer', async () => {
  vi.useFakeTimers();
  io.stall = true;
  const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const m = mount(<Probe />);
  expect(tempo.ready).toBe(false);
  await act(async () => void vi.advanceTimersByTime(3000));
  expect(tempo.ready).toBe(true);
  expect(tempo.bpm).toBe(80);
  expect(err).toHaveBeenCalledOnce();
  // The store answers again by the end of the take: what it holds must not be written over by one run.
  io.stall = false;
  hear(8);
  act(() => tempo.settle(30));
  await act(async () => undefined);
  expect(filed()).toEqual([]);
  m.unmount();
});

it('files only the step when the tempo changed part-way', async () => {
  const m = mount(<Probe />);
  await act(async () => undefined);
  hear(8);
  act(() => tempo.nudge(4));
  hear(8);
  act(() => tempo.settle(30));
  await act(async () => undefined);
  expect(filed()).toEqual([[expect.objectContaining({ bpm: 84, manual: true, outcome: 'none', score: undefined })]]);
  expect(tempo.bpm).toBe(84);
  m.unmount();
});

it('counts only the clicks of the take that finished, after a restart', async () => {
  const m = mount(<Probe />);
  await act(async () => undefined);
  hear(6);
  act(() => tempo.restart());
  hear(6);
  act(() => tempo.settle(30));
  await act(async () => undefined);
  // Six clicks is under two bars: a restarted take doesn't borrow the abandoned one's clicks.
  expect(filed()).toEqual([]);
  hear(8);
  act(() => tempo.settle(30));
  await act(async () => undefined);
  expect(filed().at(-1)).toHaveLength(1);
  m.unmount();
});

it('leaves the click switch to the setup that owns it', async () => {
  const m = mount(<Probe startOn />);
  await act(async () => undefined);
  act(() => tempo.toggle());
  expect(tempo.on).toBe(false);
  await act(async () => undefined);
  expect(io.saved.filter((s) => s.key === 'metronome')).toEqual([]);
  m.unmount();
});

it.each([
  ['sounding', { on: true, live: true, beat: 1 }, false],
  ['on but paused', { on: true, live: true, beat: null }, true],
  ['on with the mic down', { on: true, live: false, beat: null }, true],
  ['off', { on: false, live: true, beat: null }, true],
])('the bpm number rests greyed unless a click sounds: %s', (_, state, grey) => {
  const m = mount(<MetronomeView bpm={92} auto={false} {...state} onToggle={() => undefined} onStep={() => undefined} />);
  const num = [...m.el.querySelectorAll('.num')].find((e) => e.textContent === '92');
  expect(num?.classList.contains('text-label2')).toBe(grey);
  m.unmount();
});
