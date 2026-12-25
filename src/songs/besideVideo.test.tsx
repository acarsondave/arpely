// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mountHook } from '../app/testDom';
import { SONGS, type Song } from '../plan/songs';
import { Video, type VideoStatus } from './player';
import { useSongState } from './songState';
import { sectionSpan } from './timeline';

/** A player the test drives: it starts, buffers and fails only when told to, and its time runs only while it plays. */
class Fake extends Video {
  asked: string[] = [];
  private from = 0;
  private since = 0;
  get at() {
    const { playing, buffering } = this.status;
    return this.from + (playing && !buffering ? (performance.now() - this.since) / 1000 : 0);
  }
  set at(to: number) {
    this.from = to;
    this.since = performance.now();
  }
  /** `late`: how long ago this really happened, as YouTube's own events can be. */
  tell(next: Partial<VideoStatus>, late = 0) {
    const at = this.at;
    this.status = { ...this.status, ...next };
    this.at = at + late;
    act(() => this.notify.forEach((cb) => cb()));
  }
  private notify = new Set<() => void>();
  override subscribe = (cb: () => void) => {
    this.notify.add(cb);
    return () => this.notify.delete(cb);
  };
  override time = () => this.at;
  override play = () => void this.asked.push('play');
  override pause = () => void this.asked.push('pause');
  override seek = (to: number) => void ((this.at = to), this.asked.push('seek'));
  /** The player torn down and built again, as theater, a rotation or a mode switch does: it opens on the whole second. */
  rebuild() {
    this.tell({ phase: 'loading', playing: false, buffering: false });
    this.at = Math.floor(this.at);
  }
}

// The chart alone, in silence: songSound.test.tsx has it with the guitar.
vi.mock('../app/songSound', () => ({ songSound: { use: () => false, set: async () => {} } }));

let video: Fake;
vi.mock('./player', async (real) => {
  const { useSyncExternalStore } = await import('react');
  return { ...(await real<typeof import('./player')>()), useVideo: () => ({ video, status: useSyncExternalStore(video.subscribe, () => video.status) }) };
});

const song: Song = { ...(SONGS[0] as Song), youtubeId: 'x', sections: (SONGS[0] as Song).sections.map((s) => ({ ...s, atSeconds: undefined })) };
let view: ReturnType<typeof mountHook<ReturnType<typeof useSongState>>>;
const s = () => view.current();
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const press = () => act(() => s().clock.toggle());

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  video = new Fake();
  view = mountHook(() => useSongState(song));
  act(() => s().setMode('along'));
});
afterEach(() => {
  view.unmount();
  vi.useRealTimers();
});

const ready = () => video.tell({ phase: 'ready', duration: 200 });
const playing = () => video.tell({ playing: true, buffering: false });
const buffering = () => video.tell({ playing: true, buffering: true });

it('waits for the recording to start, and holds while it buffers', () => {
  ready();
  press();
  expect(video.asked).toEqual(['play']);
  buffering();
  wait(2000);
  expect(s().clock.pos).toBe(0);
  playing();
  wait(1000);
  expect(s().clock.pos).toBeCloseTo(1, 1);
  buffering();
  const held = s().clock.pos;
  wait(3000);
  expect(s().clock.pos).toBe(held);
  playing();
  wait(1000);
  expect(s().clock.pos - held).toBeCloseTo(1, 1);
});

it('remembers a press made while the player loads, and starts both when it is ready', () => {
  press();
  wait(1000);
  expect([s().clock.playing, s().clock.pos, video.asked]).toEqual([true, 0, []]);
  ready();
  expect(video.asked).toEqual(['play']);
  playing();
  wait(500);
  expect(s().clock.pos).toBeCloseTo(0.5, 1);
});

it('pauses and starts with YouTube’s own controls', () => {
  ready();
  playing();
  wait(1000);
  expect([s().clock.playing, s().clock.pos > 0.9]).toEqual([true, true]);
  video.tell({ playing: false });
  const held = s().clock.pos;
  wait(1000);
  expect([s().clock.playing, s().clock.pos]).toEqual([false, held]);
});

it('plays the chart alone when the recording fails', () => {
  ready();
  press();
  video.tell({ phase: 'failed', failure: 'blocked', playing: false });
  wait(1000);
  expect([s().clock.playing, s().clock.pos > 0.9]).toEqual([true, true]);
  press();
  expect(s().clock.playing).toBe(false);
});

it('starts both again once the recording has ended', () => {
  ready();
  press();
  playing();
  wait(2000);
  video.at = 200;
  video.tell({ playing: false, ended: true });
  press();
  expect([s().clock.pos, video.at, video.asked]).toEqual([0, 0, ['play', 'seek', 'play']]);
});

it('restarts the chart with YouTube’s own replay', () => {
  ready();
  playing();
  wait(2000);
  video.tell({ playing: false, ended: true });
  video.tell({ playing: true, ended: false });
  expect(s().clock.pos).toBe(0);
});

it('cancels a start that is still pending, and gives up when the browser refuses it', () => {
  ready();
  press();
  expect(s().clock.playing).toBe(true);
  press();
  expect([s().clock.playing, video.asked]).toEqual([false, ['play', 'pause']]);
  press();
  video.tell({ refused: true });
  expect(s().clock.playing).toBe(false);
});

it('keeps the same distance after the player is rebuilt or the chart ran on alone', () => {
  ready();
  press();
  playing();
  wait(2500);
  act(() => s().clock.seek(1));
  const gap = video.at - s().clock.pos;
  video.rebuild();
  ready();
  expect(video.at - s().clock.pos).toBeCloseTo(gap, 1);
  playing();
  act(() => s().setMode('chart'));
  wait(3000);
  video.rebuild();
  act(() => s().setMode('along'));
  ready();
  expect(s().clock.pos).toBeGreaterThan(2.5);
  expect(video.at - s().clock.pos).toBeCloseTo(gap, 1);
});

it('takes its place from the video when YouTube reports a start late, and drifts no further with each pause', () => {
  ready();
  press();
  video.tell({ playing: true }, 2.9);
  expect(s().clock.pos).toBeCloseTo(2.9, 1);
  for (let i = 0; i < 3; i++) {
    wait(1000);
    video.tell({ playing: false }, -0.3);
    wait(500);
    video.tell({ playing: true });
  }
  expect(video.at - s().clock.pos).toBeCloseTo(0, 1);
});

it('stays in the section being looped after a pause', () => {
  ready();
  press();
  playing();
  // Not the first section: nothing comes before that one for the chart to slip back into.
  act(() => s().clock.next());
  act(() => s().setLoop(true));
  const { section } = s();
  const { from, to } = sectionSpan(s().t, section);
  act(() => s().clock.seek(to - 0.1));
  wait(s().t.barSeconds * 1000 + 100);
  expect(s().clock.pos).toBeCloseTo(from + 0.1, 1);
  video.tell({ playing: false }, -0.3);
  video.tell({ playing: true });
  expect([s().section, s().clock.pos]).toEqual([section, from]);
});

it('measures the gap again when the chart is sought after the two have drifted', () => {
  ready();
  press();
  playing();
  wait(1000);
  video.at = 31;
  act(() => s().clock.seek(20));
  const gap = video.at - s().clock.pos;
  buffering();
  playing();
  expect(video.at - s().clock.pos).toBeCloseTo(gap, 1);
});

it('catches up when the tab is shown again', () => {
  ready();
  press();
  playing();
  wait(1000);
  const held: FrameRequestCallback[] = [];
  const hidden = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => held.push(cb));
  wait(30000);
  hidden.mockRestore();
  held.forEach((cb) => requestAnimationFrame(cb));
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
  wait(100);
  expect(video.at).toBeGreaterThan(30);
  expect(s().clock.pos).toBeCloseTo(video.at, 1);
});

it('keeps the chart where it is when the video can’t start early enough to match', () => {
  ready();
  press();
  playing();
  act(() => s().clock.seek(50));
  act(() => s().setMode('chart'));
  act(() => s().clock.seek(10));
  const { pos } = s().clock;
  video.rebuild();
  act(() => s().setMode('along'));
  ready();
  playing();
  expect(s().clock.pos).toBeCloseTo(pos, 1);
});

it('pauses and carries on alone when a replay fails', () => {
  ready();
  press();
  playing();
  video.tell({ playing: false, ended: true });
  video.tell({ phase: 'failed', failure: 'load' });
  press();
  wait(3000);
  press();
  press();
  expect(s().clock.pos).toBeGreaterThan(2.5);
});

it('brings in a player that turns up after it was given up on', () => {
  press();
  video.tell({ phase: 'failed', failure: 'load' });
  wait(3000);
  ready();
  expect(video.asked).toEqual(['seek', 'play']);
  playing();
  expect([s().clock.playing, Math.round(s().clock.pos), Math.round(video.at)]).toEqual([true, 3, 3]);
});
