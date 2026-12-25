// @vitest-environment happy-dom
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import type { Run } from '../plan/run';
import type { SessionPlan } from '../plan/session';

const calls: string[] = [];
const rooms: (number | undefined)[] = [];
const recorded = new Set<string>();
vi.mock('../audio/coach', () => ({
  has: (key: string) => recorded.has(key),
  say: (keys: string[], { room }: { room?: number }) => (calls.push(`say ${keys.join(' ')}`), rooms.push(room), 1),
  prepare: (lines: () => string[]) => calls.push(`prepare ${lines().join(' ')}`),
  stopCoach: () => calls.push('stop'),
  sleepCoach: () => calls.push('sleep'),
}));
const { useCoach } = await import('./coachSpeech');

type Stage = Parameters<typeof useCoach>[0];
const plan = (mode: SessionPlan['mode']) => ({ mode, tasks: [{ id: 't0', drill: 'changes', seconds: 60 }, { id: 't1', drill: 'none' }] }) as unknown as SessionPlan;
const take = (value: string, best = false, outcome = 'done') => ({ planAt: 0, at: 1, results: { t0: { outcome, seconds: 60, score: { value, unit: '/min', best } } } }) as unknown as Run;
const run = take('23');
type Props = { stage: Stage; mode?: SessionPlan['mode']; on?: boolean; played?: Run; streak?: number | null };
function Probe({ stage, mode = 'coached', on = true, played = run, streak = null }: Props) {
  useCoach(stage, plan(mode), played, on, streak);
  return null;
}
const said = () => calls.filter((c) => c.startsWith('say'));

afterEach(() => {
  calls.length = 0;
  rooms.length = 0;
  recorded.clear();
  vi.useRealTimers();
});

describe('useCoach', () => {
  it('says a rest line and the end line by mode, and loads the next intro at a rest', () => {
    const view = mount(<Probe stage="rest" />);
    view.render(<Probe stage="summary" />);
    view.unmount();
    const quick = mount(<Probe stage="summary" mode="quick" />);
    quick.unmount();
    expect(said()).toEqual(['say rest', 'say session_end', 'say quick_end']);
    // A slow line has the whole rest (60 s after a minute's task) to be said in; nothing follows the summary's.
    expect(rooms.map((r) => Math.round((r ?? 0) / 1000))).toEqual([60, Infinity, Infinity]);
    expect(calls).toContain('prepare last_task intro_timer');
  });

  it('gives a rest line only the time left when the voice comes on part way', () => {
    vi.useFakeTimers({ toFake: ['performance'] });
    const view = mount(<Probe stage="rest" on={false} />);
    vi.advanceTimersByTime(56_000);
    view.render(<Probe stage="rest" />);
    view.unmount();
    expect(rooms).toEqual([4000]);
  });

  it('loads both ways on from the resume card: the drill it stopped at, and the hello and first drill of starting over', () => {
    const at = { mode: 'coached', tasks: [{ id: 't0', drill: 'picking' }, { id: 't1', drill: 'none' }] } as unknown as SessionPlan;
    const Card = () => (useCoach('resume', at, run, true, null, false, 'returning'), null);
    mount(<Card />).unmount();
    expect(calls).toContain('prepare last_task intro_timer returning intro_picking');
  });

  it('names the last changes count and the streak only where the voice recorded that value', () => {
    for (const k of ['best_count-23', 'take_count-23', 'streak_days-5']) recorded.add(k);
    for (const played of [take('23', true), take('23'), take('24'), take('23', false, 'uncounted')]) mount(<Probe stage="rest" played={played} />).unmount();
    for (const streak of [5, 6, null]) mount(<Probe stage="summary" streak={streak} />).unmount();
    expect(said()).toEqual(['say best_count-23 rest', 'say take_count-23 rest', 'say rest', 'say rest', 'say session_end streak_days-5', 'say session_end streak_continue', 'say session_end']);
  });

  it('goes quiet when the mic gate, tuning or a drill starts, or the voice is turned off', () => {
    const view = mount(<Probe stage="rest" />);
    for (const stage of ['gate', 'tune', 'task'] as const) {
      calls.length = 0;
      view.render(<Probe stage={stage} />);
      expect(calls).toContain('stop');
    }
    view.render(<Probe stage="rest" />);
    calls.length = 0;
    view.render(<Probe stage="rest" on={false} />);
    expect(calls).toEqual(['stop']);
    view.unmount();
  });

  it('never speaks in a single task', () => {
    const view = mount(<Probe stage="rest" mode="task" />);
    view.render(<Probe stage="summary" mode="task" />);
    view.unmount();
    expect(said()).toEqual([]);
    expect(calls.some((c) => c.startsWith('prepare'))).toBe(false);
  });

  it('keeps the intro through StrictMode’s rehearsal remount, and rests the audio on leaving', () => {
    vi.useFakeTimers();
    const view = mount(
      <StrictMode>
        <Probe stage="intro" />
      </StrictMode>,
    );
    vi.runAllTimers();
    expect(calls).not.toContain('sleep');
    view.unmount();
    vi.runAllTimers();
    expect(calls).toContain('sleep');
  });
});
