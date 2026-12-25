// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mountHook } from '../app/testDom';
import type { playScore, Playing } from '../audio/player';
import { SoundProblem } from '../audio/speaker';
import { SONGS } from '../plan/songs';
import { useSongState } from './songState';
import { sectionSpan } from './timeline';

/** The guitar, with its loading and its position moved by hand. */
type PlayOptions = Parameters<typeof playScore>[1];
type Take = { opts: PlayOptions; at: number; stopped: boolean; loop: unknown; speed: number; start: () => Promise<void>; fail: (err: Error) => Promise<void> };
let takes: Take[];
vi.mock('../audio/player', () => ({
  warmScore: () => {},
  playScore: (_: unknown, opts: PlayOptions) =>
    new Promise<Playing>((resolve, reject) => {
      const take: Take = {
        opts, at: opts.from ?? 0, stopped: false, loop: opts.loop, speed: opts.speed,
        start: () => act(async () => resolve({
          pos: () => take.at,
          seek: (to) => void (take.at = to),
          setSpeed: (v) => void (take.speed = v),
          setLoop: (v) => void (take.loop = v),
          stop: () => void (take.stopped = true),
        })),
        fail: (err) => act(async () => reject(err)),
      };
      takes.push(take);
    }),
}));
const sound = vi.hoisted(() => ({ on: true, tell: new Set<() => void>() }));
vi.mock('../app/songSound', async () => {
  const { useSyncExternalStore } = await import('react');
  const subscribe = (cb: () => void) => {
    sound.tell.add(cb);
    return () => sound.tell.delete(cb);
  };
  const set = async (on: boolean) => {
    sound.on = on;
    sound.tell.forEach((cb) => cb());
  };
  return { songSound: { use: () => useSyncExternalStore(subscribe, () => sound.on), set } };
});

const song = { ...(SONGS[0] as (typeof SONGS)[number]), youtubeId: undefined };
let view: ReturnType<typeof mountHook<ReturnType<typeof useSongState>>>;
const s = () => view.current();
const last = () => takes[takes.length - 1] as Take;
const press = () => act(() => s().clock.toggle());
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

beforeEach(() => {
  takes = [];
  sound.on = true;
  vi.useFakeTimers({ toFake: ['performance', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  view = mountHook(() => useSongState(song));
  act(() => s().setMode('chart'));
});
afterEach(() => {
  view.unmount();
  vi.useRealTimers();
});

it('holds the chart still until the guitar sounds, then follows it', async () => {
  press();
  expect([s().sound.starting, s().clock.playing]).toEqual([true, false]);
  wait(2000);
  expect(s().clock.pos).toBe(0);
  await last().start();
  expect([s().sound.starting, s().clock.playing]).toEqual([false, true]);
  last().at = 3.2;
  wait(50);
  expect(s().clock.pos).toBe(3.2);
});

it('says why there is no sound, leaves the chart stopped, and clears it on the next press', async () => {
  press();
  await last().fail(new SoundProblem('load'));
  expect(s().sound.problem).toContain('didn’t load');
  expect(s().clock.playing).toBe(false);
  press();
  expect([s().sound.problem, s().sound.starting]).toEqual([undefined, true]);
});

it('a second press while it loads calls it off, even once it has loaded', async () => {
  press();
  press();
  expect(s().sound.starting).toBe(false);
  await last().start();
  expect(last().stopped).toBe(true);
  expect(s().clock.playing).toBe(false);
});

it('keeps its place when the sound stops by itself, and plays on from there', async () => {
  press();
  await last().start();
  last().at = 5;
  act(() => last().opts.onEnd(new SoundProblem('stuck')));
  wait(50);
  expect([s().clock.playing, s().clock.pos]).toEqual([false, 5]);
  expect(s().sound.problem).toBeTruthy();
  press();
  expect(last().opts.from).toBe(5);
});

it('passes on the pace, the looped section and a jump, also one made while it loads', async () => {
  press();
  act(() => s().clock.next());
  const to = s().clock.pos;
  expect(to).toBeGreaterThan(0);
  await last().start();
  expect(last().at).toBe(to);
  act(() => s().setPace('0.75'));
  act(() => s().setLoop(true));
  expect(last().speed).toBe(0.75);
  expect(last().loop).toEqual(sectionSpan(s().t, s().section));
});

it('turned off mid-song the chart runs on in silence, and turned on again the guitar joins there', async () => {
  press();
  await last().start();
  last().at = 4;
  wait(50);
  act(() => s().sound.toggle());
  expect(last().stopped).toBe(true);
  wait(1000);
  expect(s().clock.pos).toBeGreaterThan(4.5);
  const { pos } = s().clock;
  act(() => s().sound.toggle());
  expect(takes).toHaveLength(2);
  expect(last().opts.from).toBeCloseTo(pos, 1);
});

it('stops when the song is left, loading or playing', async () => {
  press();
  const loading = last();
  view.unmount();
  await loading.start();
  expect(loading.stopped).toBe(true);
  view = mountHook(() => useSongState(song));
  act(() => s().setMode('chart'));
  press();
  await last().start();
  const playing = last();
  view.unmount();
  expect(playing.stopped).toBe(true);
  view = mountHook(() => useSongState(song));
});
