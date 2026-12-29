import { beforeEach, expect, it, vi } from 'vitest';
import type { Task } from '../store/model';
import { countStep } from './countTempo';
import { COUNT_STEP_MS } from './intro';

const prefs = vi.hoisted(() => ({ now: {} as Record<string, unknown> }));
vi.mock('../store/prefs', async (real) => ({ ...(await real<object>()), getPref: async (key: string) => prefs.now[key] }));

const task = (drill: Task['drill'], extra: Partial<Task> = {}): Task => ({ id: 'a', title: 'A', drill, seconds: 60, note: '', ...extra });
const none = { scales: null, spider: null };

beforeEach(() => void (prefs.now = {}));

it('counts at the tempo the drill will click at', async () => {
  expect(await countStep(task('timing', { tempo: 80 }), true, none)).toBe(750);
  expect(await countStep(task('none', { tempo: 100 }), true, none)).toBe(600);
  expect(await countStep(task('changes', { chords: ['G', 'C'] }), true, none)).toBe(1000);
  expect(await countStep(task('spider'), true, { scales: null, spider: { fret: 1, bpm: 75, click: true, ramp: false } })).toBe(800);
});

it('takes every other beat when they are too close for words', async () => {
  expect(await countStep(task('timing', { tempo: 160 }), true, none)).toBe(750);
});

it('keeps its own step for a drill with no click', async () => {
  expect(await countStep(task('song'), true, none)).toBe(COUNT_STEP_MS);
  prefs.now = { metronome: { 'timed:none:A': false, 'chosen:timed:none:A': true } };
  expect(await countStep(task('none', { tempo: 100 }), true, none)).toBe(COUNT_STEP_MS);
  expect(await countStep(task('circle'), true, none)).toBe(COUNT_STEP_MS);
  expect(await countStep(task('spider'), true, { scales: null, spider: { fret: 1, bpm: 75, click: false, ramp: false } })).toBe(COUNT_STEP_MS);
});
