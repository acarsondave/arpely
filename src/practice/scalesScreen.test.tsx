// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import type { Task } from '../store/model';
import { Scales } from './Scales';
import { SCALE_START, scaleSequence, type ScaleConfig } from '../drills/scales';

// The drill's ear, driven by the test: a note "heard" while it listens.
const ear = vi.hoisted(() => ({ hear: undefined as ((midi: number, cents: number, at: number) => void) | undefined }));
vi.mock('../audio/notes', () => ({ useHeardNotes: (listening: boolean, onNote: NonNullable<typeof ear.hear>) => void (ear.hear = listening ? onNote : undefined) }));
vi.mock('../audio/drillRecord', () => {
  const record = { start: () => undefined, log: undefined };
  return { useDrillRecord: () => record };
});
vi.mock('../ui/media', () => ({ BP: {}, useMedia: () => false, useDesktop: () => false, motionTiming: () => ({ duration: 0, easing: 'linear' }), useReducedMotion: () => true }));
// The mic, the click and kept settings, driven by the test; the keys the screen binds are read back.
const io = vi.hoisted(() => ({ mic: 'off', beat: 0, clicking: [] as boolean[], keys: {} as Record<string, () => void>, prefs: {} as Record<string, unknown> }));
vi.mock('../audio/browser', () => ({ useInputState: () => ({ status: io.mic }), useInputLevel: () => null }));
vi.mock('../audio/metronome', () => ({ useMetronome: (on: boolean) => (io.clicking.push(on), on ? io.beat++ % 4 : null) }));
vi.mock('../store/prefs', async (orig) => ({
  ...(await orig<typeof import('../store/prefs')>()),
  getPref: (k: string) => Promise.resolve(io.prefs[k]),
  setPref: (k: string, v: unknown) => Promise.resolve(void (io.prefs[k] = v)),
}));
vi.mock('../app/shortcuts', () => ({ useShortcuts: (keys: Record<string, () => void>) => void (io.keys = keys) }));
vi.mock('@number-flow/react', () => ({ default: ({ value }: { value: number }) => <span>{value}</span> }));

const task: Task = { id: 's', title: 'Scales', drill: 'scales', seconds: 60, note: '' } as Task;
const noop = () => undefined;
/** A minor pentatonic, position 1, up: twelve notes. */
const NOTES = scaleSequence(SCALE_START).seq.map((x) => x.midi);
let view: ReturnType<typeof mount>;

const sr = () => view.el.querySelector('[role="status"]')?.textContent ?? '';
const press = (name: string) => {
  const b = [...view.el.querySelectorAll('button')].find((x) => x.textContent?.includes(name) || x.getAttribute('aria-label') === name);
  if (!b) throw new Error(`no ${name} button`);
  act(() => b.click());
};
/** Each note half a second after the last, an even hand at 120 bpm. The ear names it 40 or 120 ms later, so only its own time is even. */
const play = async (notes: readonly number[]) => {
  for (const m of notes) {
    const late = m % 2 ? 40 : 120;
    await act(async () => void vi.advanceTimersByTime(late));
    act(() => ear.hear?.(m, 0, (performance.now() - late) / 1000));
    await act(async () => void vi.advanceTimersByTime(500 - late));
  }
};
const runOut = () => act(async () => void vi.advanceTimersByTime(70_000));
const mountScales = (props: { best?: number; cfg?: ScaleConfig; onSettle?: (o: unknown, s: number, score?: { best: boolean }) => void }) => {
  const ui = (best = props.best) => <Scales task={task} cfg={props.cfg ?? SCALE_START} coached={false} best={best} onSettle={props.onSettle ?? noop} onNext={noop} onSkipNext={noop} onEnd={noop} />;
  view = mount(ui());
  return (best?: number) => view.render(ui(best));
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  view.unmount();
  vi.useRealTimers();
  Object.assign(io, { mic: 'off', beat: 0, clicking: [], keys: {}, prefs: {} });
});

describe('Scales, on screen', () => {
  it('grades a pass at its end, and a pause neither listens nor counts as a gap', async () => {
    mountScales({});
    await play(NOTES.slice(0, 11));
    expect(sr()).toBe('');
    await play(NOTES.slice(11));
    expect(sr()).toBe('12 of 12 clean.');

    await play(NOTES.slice(0, 3));
    press('Pause');
    expect(sr()).toBe('Paused, 3 of 12 clean.');
    expect(ear.hear).toBeUndefined();
    await act(async () => void vi.advanceTimersByTime(10_000));
    press('Resume');
    await play(NOTES.slice(3));
    expect(sr()).toBe('12 of 12 clean.');

    await runOut();
    // Every gap heard was 500 ms; the ten seconds paused would have pulled evenness far down.
    expect(sr()).toBe('12 of 12 notes. Evenness 100 percent.');
    expect(view.el.textContent).toContain('120bpm');
  });

  it('holds the best from before the take once it is saved, until Again', async () => {
    const settled: boolean[] = [];
    const rerender = mountScales({ best: 5, onSettle: (_o, _s, score) => void settled.push(score?.best ?? false) });
    await play(NOTES);
    await runOut();
    expect(settled).toEqual([true]);
    expect(sr()).toContain('New best.');
    // Saving the take raises the library's best to it; the result still celebrates the take.
    rerender(12);
    expect(sr()).toContain('New best.');

    press('Again');
    await play(NOTES);
    await runOut();
    expect(settled).toEqual([true, false]);
    expect(sr()).not.toContain('New best.');
  });
});

describe('Scales, the click', () => {
  it('binds M only with the mic live, and files the run under its scale, key and position', async () => {
    const rerender = mountScales({ cfg: { ...SCALE_START, key: 'C' } });
    await act(async () => undefined);
    expect(io.keys.m).toBeUndefined();

    io.mic = 'live';
    rerender();
    expect(io.keys.m).toBeDefined();
    const toggle = () => view.el.querySelector('button[aria-pressed]');
    // The setup's Click switch was on, so the click starts on.
    expect(toggle()?.getAttribute('aria-pressed')).toBe('true');

    await play(NOTES);
    await runOut();
    const kept = io.prefs.tempo as Record<string, { bpm: number; outcome: string }[]>;
    expect(Object.keys(kept)).toEqual(['scales:minpent-C-1']);
    expect(kept['scales:minpent-C-1']?.[0]).toMatchObject({ bpm: 80, outcome: 'clean' });
  });

  it('M turns the click off mid-take', async () => {
    io.mic = 'live';
    mountScales({});
    await act(async () => undefined);
    await play(NOTES.slice(0, 4));
    expect(io.clicking.at(-1)).toBe(true);
    act(() => io.keys.m?.());
    expect(io.clicking.at(-1)).toBe(false);
    expect(view.el.querySelector('button[aria-pressed]')?.getAttribute('aria-pressed')).toBe('false');
    await act(async () => undefined);
    expect(io.prefs.scalesConfig).toEqual({ ...SCALE_START, click: false });
    // The take carries on without it and grades the pass as before.
    await play(NOTES.slice(4));
    expect(io.clicking.at(-1)).toBe(false);
    expect(sr()).toBe('12 of 12 clean.');
  });
});
