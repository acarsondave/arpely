// @vitest-environment happy-dom
import { act, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import type { Task } from '../store/model';
import { EarQuiz } from './EarQuiz';
import { START, typeOf } from '../drills/chordQuiz';

// The screen's keys, as the shortcut layer would run them, and how often the question was played.
// `asked` is the chords the last play rang, by name: voicing passes the name straight through.
const io = vi.hoisted(() => ({ keys: {} as Record<string, (() => void) | undefined>, plays: 0, asked: [] as unknown[], capo: 0, listening: false, retune: undefined as unknown as (up: number) => void }));
vi.mock('../app/shortcuts', () => ({ useShortcuts: (map: Record<string, () => void>) => void (io.keys = map) }));
vi.mock('../audio/tones', () => ({
  CHORD_SEC: 1,
  CHORD_GAP_SEC: 0.5,
  warmNotes: () => undefined,
  playChords: (chords: unknown[], capo: number) => {
    io.plays++;
    io.asked = chords;
    io.capo = capo;
    return Promise.resolve({ stop: () => undefined });
  },
}));
vi.mock('../drills/chordQuiz', async (orig) => ({ ...(await orig<typeof import('../drills/chordQuiz')>()), voicing: (chord: string) => chord }));
vi.mock('../audio/heardChord', () => ({ useHeardChord: (on: boolean) => void (io.listening = on) }));
vi.mock('../audio/drillRecord', () => {
  const record = { start: () => undefined, log: undefined };
  return { useDrillRecord: () => record };
});
vi.mock('../ui/media', () => ({ BP: {}, useMedia: () => false, useDesktop: () => false, motionTiming: () => ({ duration: 0, easing: 'linear' }), useReducedMotion: () => true }));
vi.mock('@number-flow/react', () => ({ default: ({ value }: { value: number }) => <span data-count>{value}</span> }));

const task: Task = { id: 'q', title: 'Ear quiz', drill: 'chordtype', seconds: 600, note: '' } as Task;
const noop = () => undefined;
let view: ReturnType<typeof mount>;

const sr = () => view.el.querySelector('[role="status"]')?.textContent ?? '';
const count = () => view.el.querySelector('[data-count]')?.textContent;
const key = (k: string) => act(() => io.keys[k]?.());
/** The missed list as it reads, row by row; only drawn at the end of the round. */
const rows = () => [...view.el.querySelectorAll('ul[aria-label="Missed"] li')].map((li) => li.textContent);
/** Math.random as a fixed sequence, so the same questions are drawn every run. */
const seeded = () => {
  let s = 7;
  vi.spyOn(Math, 'random').mockImplementation(() => ((s = (s * 16807) % 2147483647) - 1) / 2147483646);
};
/** Lets the queued play start, so the sound has begun and any pulse can run. */
const settle = () =>
  act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });

beforeEach(() => {
  vi.useFakeTimers();
  io.plays = 0;
});
afterEach(() => {
  view.unmount();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('ear quiz screen', () => {
  it('plays its chords at the capo it listens with', async () => {
    seeded();
    view = mount(<EarQuiz task={task} kind="chordtype" coached={false} standing={START} onStanding={noop} known={null} byEar={false} pitch={{ up: 2, refHz: 440 }} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />);
    await settle();
    expect(io.capo).toBe(2);
  });

  it('closes the mic while a new tuning plays the question again', async () => {
    seeded();
    const Retuned = () => {
      const [up, setUp] = useState(0);
      io.retune = setUp;
      return <EarQuiz task={{ ...task, drill: 'nextchord' } as Task} kind="nextchord" coached={false} standing={START} onStanding={noop} known={null} byEar pitch={{ up, refHz: 440 }} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />;
    };
    view = mount(<Retuned />);
    await settle();
    await act(async () => void vi.advanceTimersByTime(5000));
    expect(io.listening).toBe(true);
    act(() => io.retune(-1));
    await settle();
    expect(io.capo).toBe(-1);
    expect(io.listening).toBe(false);
    await act(async () => void vi.advanceTimersByTime(5000));
    expect(io.listening).toBe(true);
  });

  it('ticks the count with the verdict and ignores 1-4 and R through a verdict and a pause', async () => {
    seeded();
    view = mount(<EarQuiz task={task} kind="chordtype" coached={false} standing={START} onStanding={noop} known={null} byEar={false} pitch={{ up: 0, refHz: 440 }} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />);
    await settle();
    expect(sr()).toBe('Major or minor?');
    const asked = io.plays;

    key('1');
    const verdict = sr();
    const won = verdict.startsWith('Right');
    expect(verdict).toMatch(/^(Right|It was)/);
    expect(count()).toBe(won ? '1' : '0');
    await settle();
    const played = io.plays;
    for (const k of ['1', '2', '3', '4', 'r']) key(k);
    await settle();
    expect(sr()).toBe(verdict);
    expect(count()).toBe(won ? '1' : '0');
    expect(io.plays).toBe(played);
    // Only a wrong answer plays the question again, so the right one is heard.
    expect(played - asked).toBe(won ? 0 : 1);
    // The buttons are inert through the verdict and a pause, and lose their press and lift with it.
    const inert = () => {
      const bs = [...view.el.querySelectorAll('button[aria-keyshortcuts]')].filter((b) => /^[1-4R]$/.test(b.getAttribute('aria-keyshortcuts') ?? ''));
      return bs.length === 3 && bs.every((b) => b.getAttribute('aria-disabled') === 'true' && !b.className.includes('press'));
    };
    expect(inert()).toBe(true);

    await act(async () => void vi.advanceTimersByTime(3000));
    await settle();
    expect(sr()).toBe('Major or minor?');
    expect(inert()).toBe(false);
    key('Space');
    expect(sr()).toBe('Paused.');
    expect(inert()).toBe(true);
    const before = io.plays;
    for (const k of ['1', '2', '3', '4', 'r']) key(k);
    await settle();
    expect(sr()).toBe('Paused.');
    expect(count()).toBe(won ? '1' : '0');
    expect(io.plays).toBe(before);
  });

  it('lists each miss as a row: what played and what it was', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.3);
    view = mount(<EarQuiz task={{ ...task, seconds: 5 }} kind="chordtype" coached={false} standing={START} onStanding={noop} known={null} byEar={false} pitch={{ up: 0, refHz: 440 }} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />);
    await settle();
    // A fixed draw and alternating answers: one is wrong within two, then the take runs out.
    for (let i = 0; i < 6 && !sr().startsWith('It was'); i++) {
      key(i % 2 ? '2' : '1');
      if (sr().startsWith('It was')) break;
      await act(async () => void vi.advanceTimersByTime(1100));
      await settle();
    }
    const missedAnswer = sr().replace(/^It was (.*)\.$/, '$1');
    await act(async () => void vi.advanceTimersByTime(6000));
    expect(rows().length).toBeGreaterThan(0);
    expect(rows()[0]?.endsWith(missedAnswer)).toBe(true);
  });

  /** Plays a seeded two-minute round until `misses` distinct chords are missed, then lets it run out; returns them in order. */
  const missRound = async (misses: number) => {
    seeded();
    view = mount(<EarQuiz task={{ ...task, seconds: 120 }} kind="chordtype" coached={false} standing={START} onStanding={noop} known={null} byEar={false} pitch={{ up: 0, refHz: 440 }} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />);
    await settle();
    // A new chord is answered wrong and a missed one coming back right, so the round keeps drawing new ones.
    // Keys 1-3 are Major, Minor and 7th at every level.
    const order: string[] = [];
    for (let i = 0; i < 30 && order.length < misses; i++) {
      const chord = String(io.asked[0]);
      const type = typeOf(chord);
      const repeat = order.includes(chord);
      key(repeat ? String(['Major', 'Minor', '7th'].indexOf(type) + 1) : type === 'Major' ? '2' : '1');
      expect(sr()).toMatch(repeat ? /^Right/ : `It was ${type}.`);
      if (!repeat) order.push(chord);
      await act(async () => void vi.advanceTimersByTime(2700));
      await settle();
    }
    expect(order).toHaveLength(misses);
    await act(async () => void vi.advanceTimersByTime(120_000));
    return order;
  };
  const row = (c: string) => `${c}${typeOf(c)}`;

  it('lists every missed chord, however many there were', async () => {
    const order = await missRound(6);
    expect(rows()).toEqual(order.map(row));
    expect(sr()).toContain(`Missed: ${order.map((c) => `${c}, it was ${typeOf(c)}`).join('; ')}.`);
  });

  it('pulses the right answer with its replay only after a tap, and pops only a tapped right answer', async () => {
    seeded();
    view = mount(<EarQuiz task={task} kind="chordtype" coached={false} standing={START} onStanding={noop} known={null} byEar={false} pitch={{ up: 0, refHz: 440 }} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />);
    await settle();
    const answers = () => [...view.el.querySelectorAll<HTMLButtonElement>('[aria-label="Answer"] button')];
    const seen = new Set<string>();
    // Taps and keys in turn, on either answer, until each of the four outcomes has been checked.
    for (let i = 0; i < 40 && seen.size < 4; i++) {
      const by = i % 2 ? 'key' : 'tap';
      const pick = (i >> 1) % 2;
      if (by === 'key') key(String(pick + 1));
      else act(() => answers()[pick]?.click());
      const verdict = sr();
      const right = answers().find((b) => verdict === `It was ${b.textContent}.`);
      if (right) {
        // The pulse starts with the replayed chord, so not before its sound, and never after a key.
        expect(right.className).not.toContain('fx-replay');
        await settle();
        expect(right.className.includes('fx-replay')).toBe(by === 'tap');
      } else {
        expect(verdict).toMatch(/^Right/);
        expect(answers().some((b) => b.className.includes('fx-pop'))).toBe(by === 'tap');
      }
      seen.add(`${by} ${right ? 'wrong' : 'right'}`);
      await act(async () => void vi.advanceTimersByTime(3000));
      await settle();
    }
    expect(seen.size).toBe(4);
  });
});
