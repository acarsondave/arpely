// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { question, STAGES, type Question } from '../drills/circleQuiz';
import type { Recall } from '../drills/recall';
import type { Task } from '../store/model';
import { NoteCircle } from './Circle';

const keys = vi.hoisted(() => ({ now: {} as Record<string, () => void> }));
vi.mock('../app/shortcuts', () => ({ useShortcuts: (map: Record<string, () => void>) => void (keys.now = { ...keys.now, ...map }) }));
const memory = vi.hoisted(() => ({ kept: [] as string[], recall: {} as Recall }));
vi.mock('../store/circleRecall', () => ({
  readCircle: async () => memory.recall,
  keepCircle: async (id: string, m: { lapses: number }) => void memory.kept.push(`${id} ${m.lapses ? 'missed' : 'right'}`),
}));
vi.mock('../ui/media', async (orig) => ({ ...(await orig<typeof import('../ui/media')>()), motionTiming: () => ({ duration: 0, easing: 'linear' }) }));
vi.mock('@number-flow/react', () => ({ default: ({ value }: { value: number }) => <span>{value}</span> }));

const TASK = { id: 'c', title: 'Note circle', drill: 'circle', seconds: 60, note: '' } as Task;
const settle = vi.fn();
let m: ReturnType<typeof mount>;

const wait = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));
const named = () => [...m.el.querySelectorAll('[data-place]')].map((e) => e.textContent).filter(Boolean);
const key = (name: string) => m.el.querySelector<HTMLButtonElement>(`[aria-label="Answers"] [aria-label="${name}"]`) as HTMLButtonElement;
const type = (k: string) => act(async () => keys.now[k]?.());
const press = (name: string) => act(async () => key(name).click());
/** The question on screen, found by its words. */
const asked = (): Question => {
  const [lead, note] = [...(m.el.querySelector('h2')?.children ?? [])].map((e) => e.textContent);
  return STAGES.flat().map(question).find((q) => q.lead === lead && q.note === note) as Question;
};

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance', 'Date'] });
  memory.kept = [];
  settle.mockReset();
  // One question is due, so it is the first asked.
  memory.recall = { 'next:up:0': { streak: 1, ease: 2.2, interval: 1, due: 1, last: 1, seen: 1, lapses: 0 } };
  m = mount(<NoteCircle task={TASK} coached={false} onSettle={settle} onNext={() => undefined} onSkipNext={() => undefined} onEnd={() => undefined} />);
  await act(async () => undefined);
});
afterEach(() => {
  m.unmount();
  vi.useRealTimers();
});

it('names only the note it asks about, then the answer in its place', async () => {
  expect(asked().id).toBe('next:up:0');
  expect(named()).toEqual(['C']);
  // Nor does a screen reader hear the answer early.
  const said = [...m.el.querySelectorAll('[role="status"], [role="img"]')].map((e) => `${e.textContent} ${e.getAttribute('aria-label')}`).join(' ');
  expect(said).not.toMatch(/C sharp|C♯|D flat|D♭/);
  await press('Sharp');
  await press('C sharp');
  expect(named()).toEqual(['C', 'C♯']);
  expect(m.el.querySelector('h2')?.textContent).toContain('D♭');
  expect(memory.kept).toEqual(['next:up:0 right']);
  await wait(900);
  expect(named()).toHaveLength(1);
});

it('takes the flat name too, and one answer a question', async () => {
  await press('Flat');
  await press('D flat');
  await type('e');
  expect(memory.kept).toEqual(['next:up:0 right']);
});

it('shows the answer to a question left too long and counts it missed', async () => {
  await wait(12_100);
  expect(named()).toEqual(['C', 'C♯']);
  expect(memory.kept).toEqual(['next:up:0 missed']);
});

it('is scored in its own unit, so the easier circle it replaced is not the best to beat', async () => {
  await press('Sharp');
  await press('C sharp');
  await wait(60_500);
  expect(settle).toHaveBeenCalledWith('done', 60, { value: 1, unit: 'named', best: false });
});

it('gives a paused question only the time it had left', async () => {
  await wait(10_000);
  await type('Space');
  await wait(60_000);
  expect(memory.kept).toEqual([]);
  await type('Space');
  await wait(1500);
  expect(memory.kept).toEqual([]);
  await wait(800);
  expect(memory.kept).toEqual(['next:up:0 missed']);
});

it('does not take an A typed as the clock runs out for Again', async () => {
  await press('Sharp');
  await press('C sharp');
  await wait(60_300);
  expect(settle).toHaveBeenCalledTimes(1);
  await type('a');
  expect(m.el.querySelector('[data-place]')).toBeNull();
  await wait(1100);
  await type('a');
  expect(m.el.querySelector('[data-place]')).not.toBeNull();
});
