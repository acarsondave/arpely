// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { SONGS } from '../plan/songs';
import { CHORD_DRILLS, DRILLS, type Task } from '../store/model';
import { shapeOf } from '../ui/Chord';
import { pictureOf } from './TaskPicture';
import { metaOf, TaskPreview } from './TaskPreview';

// Unanswered until a test asks: a setup read by one test would otherwise be remembered in the next.
const prefs = vi.hoisted(() => ({ answer: [] as (() => void)[] }));
vi.mock('../store/prefs', async (actual) => ({ ...(await actual<object>()), getPref: () => new Promise((r) => prefs.answer.push(() => r(undefined))) }));

const task = (over: Partial<Task>): Task => ({ id: 't', title: 'T', drill: 'none', seconds: 180, note: '', ...over });
let shown: ReturnType<typeof mount>;
const draw = (t: Task) => (shown = mount(<TaskPreview task={t} hist={null} onEdit={() => undefined} />)).el;
const pictures = (el: HTMLElement) => [...el.querySelectorAll('[role=img]')].map((p) => p.getAttribute('aria-label')?.split(':')[0]);
afterEach(() => shown.unmount());

it.each(DRILLS.filter((d) => d.kind !== 'none' && d.kind !== 'song' && !CHORD_DRILLS.includes(d.kind)).map((d) => d.kind))('draws what a %s task plays, with nothing set on it', (drill) => {
  expect(pictureOf(task({ drill }))).not.toBe('timer');
  draw(task({ drill }));
});

it('draws a song from the library by its chords, and any other song as its timer', () => {
  const [song] = SONGS;
  if (!song) throw new Error('no songs');
  const el = draw(task({ drill: 'song', title: song.title }));
  expect(pictures(el)).toEqual(song.chords.filter(shapeOf).map((c) => `${c} chord`));
  shown.unmount();
  expect(pictureOf(task({ drill: 'song', title: 'One of my own' }))).toBe('timer');
  draw(task({}));
});

it('says the time once, and the drill only when the title does not', () => {
  expect(metaOf(task({ title: 'Free play' }))).toBe('');
  expect(metaOf(task({ title: 'Find the notes', drill: 'finder' }))).toBe('Note finder · 3:00');
  expect(metaOf(task({ title: 'Note circle quiz', drill: 'circle' }))).toBe('3:00');
  expect(metaOf(task({ title: 'Push', drill: 'pattern', tempo: 84, group: 'Rhythm' }))).toBe('Strum pattern · 3:00 · 84\u00a0bpm · Part of Rhythm');
  draw(task({}));
});

it('measures a percentage against 100 and names a lone session by its day', () => {
  const show = (unit: string, values: number[]) => {
    const rows = values.map((value, i) => ({ date: `2026-12-1${i}`, value }));
    return (shown = mount(<TaskPreview task={task({})} hist={{ unit, best: Math.max(...values), rows }} onEdit={() => undefined} />)).el;
  };
  const bars = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('ol [style]')].map((b) => b.style.height);
  expect(bars(show('%', [40, 50]))).toEqual(['40%', '50%']);
  shown.unmount();
  expect(bars(show('clean', [10, 20]))).toEqual(['50%', '100%']);
  shown.unmount();
  const one = show('clean', [10]);
  expect(bars(one)).toEqual([]);
  expect(one.textContent).toContain('Last session');
});

it.each(['scales', 'spider'] as const)('holds the room of a %s drawing until its setup is read', async (drill) => {
  prefs.answer.length = 0;
  const el = draw(task({ drill }));
  const card = () => el.querySelector('[role=img]')?.closest('.card-edge');
  expect(card()?.className).toContain('*:invisible');
  const drawn = card()?.childElementCount;
  await act(async () => prefs.answer.forEach((a) => a()));
  expect(card()?.className).not.toContain('*:invisible');
  expect(card()?.childElementCount).toBe(drawn);
});
