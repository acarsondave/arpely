// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import type { Task } from '../store/model';
import type { TempoRun } from '../store/tempoPrefs';
import { StrumTiming } from './Timing';

/** What the drill asked the timing ear for on each render, and the prefs it reads its tempo from. */
const io = vi.hoisted(() => ({ asked: [] as { bpm: number; running: boolean; picks?: boolean }[], tempo: undefined as Record<string, TempoRun[]> | undefined, broken: false, at: -1, played: 0 }));
vi.mock('../audio/strumTiming', async (orig) => ({
  ...(await orig<typeof import('../audio/strumTiming')>()),
  useStrumTiming: (bpm: number, { running, picks }: { running: boolean; picks?: boolean }) => {
    io.asked.push({ bpm, running, ...(picks && { picks }) });
    return { percent: io.at < 0 ? null : 90, hits: [], clicks: [], offsets: [], fx: 'listening', beat: 0, at: io.at, click: 'heard', quietMs: 0 };
  },
}));
vi.mock('../store/prefs', async (orig) => ({
  ...(await orig<typeof import('../store/prefs')>()),
  getPref: (key: string) => (io.broken ? Promise.reject(new Error('IndexedDB is not available')) : Promise.resolve(key === 'tempo' ? io.tempo : undefined)),
  setPref: () => Promise.resolve(),
}));
vi.mock('../audio/browser', () => ({ useInputState: () => ({ status: 'live' }), useInputLevel: () => null }));
vi.mock('../ui/media', () => ({ BP: {}, useMedia: () => false, useDesktop: () => false, useDeskStep: () => 0, useShortPhone: () => false, useLowPhone: () => false, motionTiming: () => ({ duration: 0, easing: 'linear' }) }));
vi.mock('./clock', async (orig) => ({ ...(await orig<typeof import('./clock')>()), useStopwatch: () => [io.played, () => undefined] }));
vi.mock('../app/shortcuts', () => ({ useShortcuts: () => undefined }));
vi.mock('../ui/InfoTip', () => ({ InfoTip: () => null }));

const noop = () => undefined;
const TASK: Task = { id: 't', title: 'Strum timing', drill: 'timing', seconds: 60, note: '' };
const clean = (bpm: number): TempoRun => ({ bpm, outcome: 'clean', manual: false, at: Date.now(), score: 90 });

async function open() {
  const m = mount(<StrumTiming task={TASK} coached={false} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />);
  await act(async () => undefined);
  return m;
}

afterEach(() => {
  io.asked = [];
  io.tempo = undefined;
  io.broken = false;
  io.at = -1;
  io.played = 0;
  document.body.innerHTML = '';
});

it('runs at the tempo the rules pick, and not before they have read the past runs', async () => {
  io.tempo = { 'timing:80': [clean(80), clean(80)] };
  const m = await open();
  expect(io.asked[0]).toEqual({ bpm: 80, running: false });
  expect(io.asked.at(-1)).toEqual({ bpm: 84, running: true });
  expect(m.el.textContent).toContain('auto bpm');
  m.unmount();
});

it('still runs, at the task tempo, when the past runs cannot be read', async () => {
  io.broken = true;
  vi.spyOn(console, 'error').mockImplementation(noop);
  const m = await open();
  expect(io.asked.at(-1)).toEqual({ bpm: 80, running: true });
  m.unmount();
});

it('takes a tempo step at once, as the player’s own tempo', async () => {
  const m = await open();
  const faster = m.el.querySelector<HTMLButtonElement>('button[aria-label="Faster"]');
  act(() => faster?.click());
  expect(io.asked.at(-1)).toEqual({ bpm: 84, running: true });
  expect(m.el.textContent).not.toContain('auto bpm');
  m.unmount();
});

it('keeps the take at its tempo under the result, when the run moves the next one up', async () => {
  io.tempo = { 'timing:80': [clean(80)] };
  const m = await open();
  expect(io.asked.at(-1)).toEqual({ bpm: 80, running: true });
  for (let at = 0; at < 10; at++) {
    io.at = at;
    m.render(<StrumTiming task={TASK} coached={false} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />);
  }
  io.played = TASK.seconds;
  m.render(<StrumTiming task={TASK} coached={false} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />);
  await act(async () => undefined);
  expect(io.asked.at(-1)?.bpm).toBe(80);
  expect(m.el.textContent).toContain('90');
  m.unmount();
});

it('times alternate picking as single picks at the tempo its timer kept, and says when to turn the pick', async () => {
  io.tempo = { 'timed:picking:Warm-up': [{ bpm: 72, outcome: 'clean', manual: true, at: Date.now() }] };
  const warmUp: Task = { id: 'w', title: 'Warm-up', drill: 'picking', seconds: 60, note: '' };
  const drill = () => <StrumTiming task={warmUp} coached={false} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />;
  const m = mount(drill());
  await act(async () => undefined);
  expect(io.asked.at(-1)).toEqual({ bpm: 72, running: true, picks: true });
  const now = () => m.el.querySelector('[aria-current="step"]')?.textContent;
  expect(now()).toBe('Flat pick');
  io.at = 36;
  m.render(drill());
  expect(now()).toBe('Angled pick');
  m.unmount();
});
