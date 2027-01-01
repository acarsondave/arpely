// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import type { UserRiff } from '../store/db';
import { startFollow, type Follow } from './follow';
import { hearAt } from './playhead';
import type { Pulse } from './keptPulse';
import { judged, useRiffRecord } from './riffRecord';

const rows = vi.hoisted((): string[] => []);
vi.mock('../audio/browser', () => ({ audioInput: { subscribe: () => () => undefined, micInfo: () => null } }));
vi.mock('../audio/diagnostics', () => ({
  beginDrill: () => ({
    mark: (kind: string, value?: string) => void rows.push(value ? `${kind} ${value}` : kind),
    event: (e: { kind: string; marks?: string; whole?: boolean }) => void rows.push(`${e.kind} ${e.marks} ${e.whole}`),
    mic: () => undefined,
    end: (why: string) => void rows.push(`end ${why}`),
  }),
}));
beforeEach(() => void (rows.length = 0));

const riff: UserRiff = { id: 'r', name: 'r', bpm: 100, slots: 4, bar: 4, beat: 2, notes: [{ s: 0, f: 0, t: 0 }, { s: 0, f: 1, t: 2 }], speed: 60, updatedAt: 0 };
const laps = { from: 0, span: [0, 4], slotSec: 0.5, grain: 1 } as const;
function Drill({ follow, run = 0, pulse = 'click' }: { follow: Follow; run?: number; pulse?: Pulse }) {
  useRiffRecord(riff, { running: true, over: false, run, follow, laps, pulse, countIn: 4 });
  return null;
}

it('writes down the pass a switch of the metronome breaks off, and the steps of each run', () => {
  const fresh = startFollow(riff);
  const { render, unmount } = mount(<Drill follow={fresh} />);
  render(<Drill follow={hearAt(fresh, 64, 0, laps).follow} />);
  render(<Drill follow={fresh} pulse="off" />);
  render(<Drill follow={fresh} pulse="drums" />);
  unmount();
  expect(rows.filter((r) => !r.startsWith('end'))).toEqual([
    'run 60%, slots 0-4, count 4, click on',
    'steps 0:64 2:65',
    'pass h- false',
    'stop',
    'resume',
    'run 60%, slots 0-4, count 4, click off',
    'steps 0:64 2:65',
    'stop',
    'resume',
    'run 60%, slots 0-4, count 4, drums',
    'steps 0:64 2:65',
    'stop',
  ]);
});

// E4, F4, G4 on the high string at slots 0, 1 and 3 of a four-slot riff.
const three = { notes: [{ s: 0, f: 0, t: 0 }, { s: 0, f: 1, t: 1 }, { s: 0, f: 3, t: 3 }] };
const after = (...notes: [midi: number, slots: number][]): Follow => notes.reduce((f, [midi, slots]) => hearAt(f, midi, slots, laps).follow, startFollow(three));

it('says which step a note was credited to and how late it was', () => {
  expect(judged(after(), 64, 0.2, laps)).toEqual({ kind: 'note', midi: 64, call: 'right', pos: 0.2, slot: 0, offMs: 100 });
  // The second time round, a little early.
  expect(judged(after([64, 0], [65, 1], [67, 3]), 64, 3.9, laps)).toEqual({ kind: 'note', midi: 64, call: 'right', pos: 3.9, slot: 0, offMs: -50 });
});

it('shows a right note that came too late as late, not as another pitch', () => {
  expect(judged(after(), 65, 2.5, laps)).toMatchObject({ call: 'ignored', slot: 1, offMs: 750 });
});

it('says wrong for a pitch the riff doesn’t have, with no step to name', () => {
  expect(judged(after(), 70, 0, laps)).toEqual({ kind: 'note', midi: 70, call: 'wrong', pos: 0 });
});

it('keeps what was played before the first beat, and what no clock could place', () => {
  expect(judged(after(), 64, -2, laps)).toEqual({ kind: 'note', midi: 64, call: 'count-in', pos: -2 });
  expect(judged(after(), 64, NaN, laps)).toEqual({ kind: 'note', midi: 64, call: 'unplaced' });
});
