import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EarIo, Sound } from '../ear/stage';
import { EarRoom } from './earRoom';

const ready = vi.hoisted(() => ({ next: null as Promise<void> | null }));
const ears = vi.hoisted(() => [] as { deafSec: number }[]);
vi.mock('./earListener', () => ({
  EarListener: class {
    deafSec = 0;
    constructor() {
      ears.push(this);
    }
    deafFor(sec: number) {
      this.deafSec = sec;
    }
    hear() {
      return () => undefined;
    }
  },
}));
const speaker = vi.hoisted(() => ({ plays: 0, stops: 0, start: [] as (() => void)[], fail: false }));
vi.mock('./browser', () => ({ audioInput: { clock: null, onBlock: () => () => undefined } }));
vi.mock('../app/guitarPitch', () => ({ guitarPitch: () => Promise.resolve({ up: 0, refHz: 440 }), playedUp: () => 0 }));
vi.mock('./output', () => ({ speakerLagMs: () => 0 }));
vi.mock('./speaker', () => ({ soundProblem: () => 'No sound' }));
vi.mock('./earNotes', () => ({
  readyEarNotes: () => {
    const slow = ready.next;
    ready.next = null;
    return slow ?? Promise.resolve();
  },
  lengthOf: (notes: Sound[]) => Math.max(...notes.map((n) => n.at + n.sec)),
  playEarNotes: () => {
    speaker.plays++;
    return new Promise((resolve, reject) => speaker.start.push(() => (speaker.fail ? reject(new Error('blocked')) : resolve({ stop: () => void speaker.stops++ }))));
  },
}));

const NOTE: Sound[] = [{ midi: 50, at: 0, sec: 2 }];
/** The speaker starts the sound asked for last. */
const starts = async () => {
  speaker.start.pop()?.();
  await vi.advanceTimersByTimeAsync(0);
};
const wait = (sec: number) => vi.advanceTimersByTimeAsync(sec * 1000);

let room: EarRoom;
let io: EarIo;
const problem = vi.fn();
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] });
  Object.assign(speaker, { plays: 0, stops: 0, start: [], fail: false });
  problem.mockClear();
  room = new EarRoom(problem);
  io = await room.open(false);
});
afterEach(() => void vi.useRealTimers());

describe('EarRoom', () => {
  it('counts from when a sound is heard, not from when it was asked for', async () => {
    const next = vi.fn();
    io.later(next, io.play(NOTE));
    await wait(5);
    expect(next).not.toHaveBeenCalled();
    await starts();
    await wait(1.9);
    expect(next).not.toHaveBeenCalled();
    await wait(0.2);
    expect(next).toHaveBeenCalledOnce();
  });

  it('plays a sound a pause cut off again from its start', async () => {
    const next = vi.fn();
    io.later(next, io.play(NOTE));
    await starts();
    await wait(1.5);
    room.pause();
    expect(speaker.stops).toBe(1);
    await wait(60);
    expect(next).not.toHaveBeenCalled();
    room.resume();
    expect(speaker.plays).toBe(2);
    await starts();
    await wait(1.9);
    expect(next).not.toHaveBeenCalled();
    await wait(0.2);
    expect(next).toHaveBeenCalledOnce();
  });

  it('holds a wait where it is once the sound is over', async () => {
    const next = vi.fn();
    io.play(NOTE);
    await starts();
    await wait(3);
    io.later(next, 4);
    await wait(3);
    room.pause();
    await wait(60);
    room.resume();
    expect(speaker.plays).toBe(1);
    await wait(0.9);
    expect(next).not.toHaveBeenCalled();
    await wait(0.2);
    expect(next).toHaveBeenCalledOnce();
  });

  it('knows which note is heard now', async () => {
    io.play([...NOTE, { midi: 57, at: 1, sec: 1 }]);
    expect(room.sounding()).toBeNull();
    await starts();
    await wait(0.5);
    expect(room.sounding()).toBe(50);
    await wait(1);
    expect(room.sounding()).toBe(57);
    room.pause();
    expect(room.sounding()).toBeNull();
    room.resume();
    await starts();
    await wait(2.1);
    expect(room.sounding()).toBeNull();
  });

  it('lets the exercise hear again when an earlier opening finishes after its own', async () => {
    let late: () => void = () => undefined;
    ready.next = new Promise((resolve) => (late = resolve));
    const old = room.open(false);
    const now = await room.open(false);
    const listening = ears.at(-1);
    late();
    await old;
    now.play(NOTE);
    expect(listening?.deafSec).toBe(Infinity);
    await starts();
    expect(listening?.deafSec).toBe(2);
  });

  it('drops a cancelled wait, paused or not', async () => {
    const next = vi.fn();
    const cancel = io.later(next, 1);
    room.pause();
    cancel();
    room.resume();
    await wait(5);
    expect(next).not.toHaveBeenCalled();
  });

  it('says why nothing sounds, and still goes on', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const next = vi.fn();
    speaker.fail = true;
    io.later(next, io.play(NOTE));
    await starts();
    expect(problem).toHaveBeenLastCalledWith('No sound');
    await wait(2.1);
    expect(next).toHaveBeenCalledOnce();
    speaker.fail = false;
    io.play(NOTE);
    await starts();
    expect(problem).toHaveBeenLastCalledWith(null);
  });
});
