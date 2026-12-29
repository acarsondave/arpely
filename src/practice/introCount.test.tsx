// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { useIntroCount } from './introCount';

const booked = vi.hoisted(() => [] as { first: number; step: number }[]);
/** How far the speaker is behind: its words come this much later than asked. */
const speaker = vi.hoisted(() => ({ behind: 0 as number | null }));
vi.mock('../audio/coachCount', () => ({
  loadCount: () => undefined,
  sayCount: (inMs: number, step: number) => (booked.push({ first: Date.now() + inMs + (speaker.behind ?? 0), step }), speaker.behind),
}));

/** The beat the drill's first click is told to land on. */
const into = vi.hoisted(() => ({ at: 0, spoken: false }));
vi.mock('../audio/countedIn', () => ({ countInto: (at: number, spoken: boolean) => void Object.assign(into, { at, spoken }) }));

const TALK_MS = 3000;
const lit: number[] = [];
let started = 0;
let blocked = 0;
let late: (ms: number) => void = () => undefined;
type Props = { clear?: boolean; step?: () => Promise<number>; talks?: boolean };

function Probe({ clear = true, step = async () => 600, talks = true }: Props) {
  const [count] = useIntroCount({
    on: true,
    talk: talks ? (_, l) => ((late = l), TALK_MS) : null,
    step,
    clear,
    onBlocked: () => void (blocked ||= Date.now()),
    onStart: () => void (started ||= Date.now()),
  });
  if (count > 0) lit[count - 1] ??= Date.now();
  return null;
}

let view: ReturnType<typeof mount>;
const show = (props: Props = {}) => void (view = mount(<Probe {...props} />));
const wait = async (ms: number) => {
  for (let t = 0; t < ms; t += 10) await act(async () => vi.advanceTimersByTimeAsync(10));
};

/** Any real time: the clock never reads 0, which is how the intro says it hasn't started. */
const START = 1_000_000;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'performance'], now: START });
  booked.length = lit.length = 0;
  started = blocked = speaker.behind = into.at = 0;
});
afterEach(() => {
  view.unmount();
  vi.useRealTimers();
});

it.each([0, 900])('says each word on its beat, at the tempo of the drill, whose first click falls where a fourth would, with the speaker %i ms behind', async (behind) => {
  speaker.behind = behind;
  show();
  await wait(6000);
  expect(booked).toHaveLength(1);
  const [{ first, step }] = booked as [{ first: number; step: number }];
  expect(step).toBe(600);
  lit.forEach((at, i) => expect(Math.abs(at - (first + i * step))).toBeLessThanOrEqual(10));
  expect(Math.abs(into.at - (first + 3 * step))).toBeLessThanOrEqual(10);
  // Open in time for its first click to be ready.
  expect(into.at - started).toBeGreaterThanOrEqual(step / 2 - 10);
  expect(lit).toHaveLength(3);
});

it('counts once, after the coach, when its lines start late', async () => {
  show();
  await wait(1000);
  act(() => late(900));
  await wait(6000);
  expect(booked).toHaveLength(1);
  expect(booked[0]?.first).toBe(START + TALK_MS + 900);
});

it('never counts towards a question: what blocks the drill comes in place of the count', async () => {
  show({ clear: false });
  await wait(6000);
  expect(blocked).toBeGreaterThan(0);
  expect([booked.length, lit.length, started]).toEqual([0, 0, 0]);
});

it.each([300, 700, 1200])('waits for a tempo that takes %i ms to read, with nothing said before the count', async (ms) => {
  show({ talks: false, step: () => new Promise((r) => setTimeout(() => r(500), ms)) });
  await wait(6000);
  const [{ first, step }] = booked as [{ first: number; step: number }];
  expect(step).toBe(500);
  lit.forEach((at, i) => expect(Math.abs(at - (first + i * step))).toBeLessThanOrEqual(10));
  expect(Math.abs(into.at - (first + 3 * step))).toBeLessThanOrEqual(10);
});

it.each([350, 700])('never lights the count without its words when the page stalls %i ms while the tempo is read', async (stall) => {
  show({ talks: false, step: () => new Promise((r) => setTimeout(() => r(500), 900)) });
  await wait(250);
  // Every timer due in the stall fires before anything renders.
  await act(async () => void vi.advanceTimersByTime(stall));
  await wait(6000);
  expect(booked).toHaveLength(1);
  const [{ first, step }] = booked as [{ first: number; step: number }];
  expect([step, into.spoken]).toEqual([500, true]);
  lit.forEach((at, i) => expect(Math.abs(at - (first + i * step))).toBeLessThanOrEqual(10));
  expect(Math.abs(into.at - (first + 3 * step))).toBeLessThanOrEqual(10);
});

it('keeps the drill on the words when a stall makes them late', async () => {
  show({ talks: false });
  await wait(250);
  // The page is busy past the first beat, so every timer due runs late, all at once.
  vi.setSystemTime(Date.now() + 700);
  await wait(6000);
  const [{ first, step }] = booked as [{ first: number; step: number }];
  expect(Math.abs(into.at - (first + 3 * step))).toBeLessThanOrEqual(10);
});

it('counts at its own pace when the tempo is never read', async () => {
  show({ talks: false, step: () => new Promise(() => undefined) });
  await wait(6000);
  expect(booked).toHaveLength(1);
  expect(lit).toHaveLength(3);
});

it('keeps words and beats together when the tempo is read too late to use', async () => {
  show({ talks: false, step: () => new Promise((r) => setTimeout(() => r(300), 1700)) });
  await wait(6000);
  const [{ first, step }] = booked as [{ first: number; step: number }];
  expect(step).not.toBe(300);
  expect(Math.abs(into.at - (first + 3 * step))).toBeLessThanOrEqual(10);
});

it.each([[0, true], [null, false]])('tells the drill whether the count was heard (speaker %s: %s)', async (behind, spoken) => {
  speaker.behind = behind;
  show();
  await wait(6000);
  expect(into.spoken).toBe(spoken);
  expect(lit).toHaveLength(3);
});
