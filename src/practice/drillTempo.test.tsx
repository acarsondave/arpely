// @vitest-environment happy-dom
import { act, useEffect } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import type { TempoRun } from '../store/tempoPrefs';
import { MetronomeView, useDrillTempo, type DrillTempo } from './metronome';

/** The prefs the hook reads and writes; `stall` makes the read never answer. */
const io = vi.hoisted(() => ({ stall: false, metronome: undefined as unknown, saved: [] as { key: string; value: unknown }[] }));
vi.mock('../store/prefs', async (orig) => ({
  ...(await orig<typeof import('../store/prefs')>()),
  getPref: (key: string) => (io.stall ? new Promise(() => undefined) : Promise.resolve(key === 'metronome' ? io.metronome : undefined)),
  setPref: (key: string, value: unknown) => {
    io.saved.push({ key, value });
    return Promise.resolve();
  },
}));

// The probe hands the hook's latest value out through a ref the test reads.
const seen: { current: DrillTempo | null } = { current: null };
function Probe({ startOn, keepOn, drill = 'd' }: { startOn?: boolean; keepOn?: (on: boolean) => void; drill?: string }) {
  const t = useDrillTempo(drill, 80, startOn, keepOn);
  useEffect(() => void (seen.current = t));
  return null;
}
const tempo = new Proxy({} as DrillTempo, { get: (_, k) => (seen.current as unknown as Record<PropertyKey, unknown>)[k] });

const filed = () => io.saved.filter((s) => s.key === 'tempo').map((s) => (s.value as Record<string, TempoRun[]>).d);
const hear = (n: number) => act(() => Array.from({ length: n }, () => tempo.sounded()));

afterEach(() => {
  io.stall = false;
  io.saved = [];
  io.metronome = undefined;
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

it('starts clicking by itself, and stays off where it was turned off', async () => {
  // Off was the default once, so an off from then is not a choice.
  io.metronome = { d: false };
  const first = mount(<Probe />);
  await act(async () => undefined);
  expect(tempo.on).toBe(true);
  act(() => tempo.toggle());
  await act(async () => undefined);
  first.unmount();
  io.metronome = io.saved.at(-1)?.value;
  const again = mount(<Probe />);
  await act(async () => undefined);
  expect(tempo.on).toBe(false);
  act(() => tempo.toggle());
  await act(async () => undefined);
  again.unmount();
  io.metronome = io.saved.at(-1)?.value;
  const back = mount(<Probe />);
  await act(async () => undefined);
  expect(tempo.on).toBe(true);
  back.unmount();
});

it('follows a switch an older version of the app made since, which leaves the mark alone', async () => {
  for (const on of [true, false]) {
    io.metronome = { d: on, 'chosen:d': true };
    const m = mount(<Probe />);
    await act(async () => undefined);
    expect(tempo.on).toBe(on);
    m.unmount();
  }
});

it('waits to be asked in a song, and remembers being asked', async () => {
  const m = mount(<Probe drill="timed:song:A" />);
  await act(async () => undefined);
  expect(tempo.on).toBe(false);
  act(() => tempo.toggle());
  await act(async () => undefined);
  m.unmount();
  io.metronome = io.saved.at(-1)?.value;
  const again = mount(<Probe drill="timed:song:A" />);
  await act(async () => undefined);
  expect(tempo.on).toBe(true);
  again.unmount();
});

it('leaves the click switch to the setup that owns it', async () => {
  const kept: boolean[] = [];
  const m = mount(<Probe startOn keepOn={(on) => void kept.push(on)} />);
  await act(async () => undefined);
  act(() => tempo.toggle());
  expect(tempo.on).toBe(false);
  await act(async () => undefined);
  expect(io.saved.filter((s) => s.key === 'metronome')).toEqual([]);
  expect(kept).toEqual([false]);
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
