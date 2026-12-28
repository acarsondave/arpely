// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import type { InputState } from '../audio/inputState';
import { clearRun } from '../plan/run';
import { clearSessionPlan, setSessionPlan } from '../plan/session';
import { library } from '../store/library';
import { Practice } from './Practice';

const io = vi.hoisted(() => ({ mic: { status: 'prompt' } as InputState, onGate: (() => undefined) as () => void, onTuned: (() => undefined) as () => void, counts: 0 }));
vi.mock('../audio/browser', async (real) => ({ ...(await real<object>()), useInputState: () => io.mic }));
vi.mock('../audio/coachCount', () => ({ loadCount: () => undefined, sayCount: () => (io.counts++, 0) }));
vi.mock('./MicGate', () => ({ MicGate: ({ onContinue }: { onContinue: () => void }) => ((io.onGate = onContinue), 'the gate') }));
vi.mock('./TuneCheck', () => ({ TuneCheck: ({ onStart }: { onStart: () => void }) => ((io.onTuned = onStart), 'the tuning check') }));
vi.mock('./Spider', async (real) => ({ ...(await real<object>()), Spider: () => 'the drill' }));

afterEach(() => {
  clearRun();
  clearSessionPlan();
  document.body.innerHTML = '';
  vi.useRealTimers();
});

const text = () => document.body.textContent ?? '';
/** Waits until the page shows `what`, and says whether a count was lit on the way. */
async function until(what: string): Promise<boolean> {
  let counted = false;
  for (let ms = 0; !text().includes(what); ms += 50) {
    if (ms > 15_000) throw new Error(`never showed "${what}": ${text().slice(0, 200)}`);
    counted ||= text().includes('Starting in 3');
    await act(async () => vi.advanceTimersByTimeAsync(50));
  }
  return counted;
}

it('asks for the mic and checks the tuning before the count, then counts once, straight into the drill', async () => {
  await library.load();
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance'] });
  setSessionPlan({ mode: 'coached', routineId: 'r', routineName: 'R', tasks: [{ id: 'a', title: 'Walk', drill: 'spider', seconds: 60, note: '' }], spider: { fret: 1, bpm: 60, click: true, ramp: false }, createdAt: Date.now() });
  const view = mount(<Practice />);
  expect(await until('the gate')).toBe(false);
  io.mic = { status: 'live', device: 'Built-in' };
  view.render(<Practice />);
  act(() => io.onGate());
  expect(await until('the tuning check')).toBe(false);
  expect(io.counts).toBe(0);
  act(() => io.onTuned());
  expect(await until('the drill')).toBe(true);
  expect(io.counts).toBe(1);
  view.unmount();
});
