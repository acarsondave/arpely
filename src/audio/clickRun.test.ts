// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { playOnSpeaker } from './clickRun';

const io = vi.hoisted(() => ({ blocked: true, asked: 0, booked: [] as number[], still: false, freed: 0 }));
vi.mock('./speaker', () => ({ freeSpeaker: () => void io.freed++ }));
vi.mock('./clickTrack', () => ({
  clicksAsFiles: () => false,
  fileClicks: () => () => undefined,
  speakerClock: () => {
    io.asked++;
    return io.blocked ? Promise.reject(new Error('no press yet')) : Promise.resolve({ now: () => (io.still ? 5 : performance.now() / 1000), latency: () => 0, click: (at: number) => (io.booked.push(at), () => undefined) });
  },
}));

beforeEach(() => {
  Object.assign(io, { blocked: true, asked: 0, booked: [], still: false, freed: 0 });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => void vi.restoreAllMocks());

const settle = () => new Promise((done) => setTimeout(done, 0));
const start = (onProblem: (stuck: boolean) => void) => playOnSpeaker(() => ({ bpm: 60, beats: 4 }), 'strum', () => undefined, onProblem);

it('a click the browser holds back says so, and starts at the next press', async () => {
  const told: boolean[] = [];
  const stop = start((stuck) => told.push(stuck));
  await settle();
  expect([told, io.booked]).toEqual([[true], []]);
  io.blocked = false;
  dispatchEvent(new Event('pointerup'));
  await vi.waitFor(() => expect(told.at(-1)).toBe(false));
  expect(io.booked.length).toBeGreaterThan(0);
  stop();
});

it('once stopped, a press starts nothing, nor does a speaker that comes up late', async () => {
  const stop = start(() => undefined);
  await settle();
  stop();
  io.blocked = false;
  dispatchEvent(new Event('pointerup'));
  await settle();
  expect(io.asked).toBe(1);
  start(() => undefined)();
  expect(io.freed).toBe(2);
  await settle();
  expect(io.booked).toEqual([]);
  // Starting had claimed the speaker again.
  expect(io.freed).toBe(3);
});

it('says so when the phone takes the sound mid-click, and a press brings it back', async () => {
  io.blocked = false;
  const told: boolean[] = [];
  const stop = start((stuck) => told.push(stuck));
  await vi.waitFor(() => expect(told.at(-1)).toBe(false));
  io.still = true;
  await vi.waitFor(() => expect(told.at(-1)).toBe(true), 4000);
  io.still = false;
  dispatchEvent(new Event('click'));
  await vi.waitFor(() => expect(told.at(-1)).toBe(false));
  stop();
});
