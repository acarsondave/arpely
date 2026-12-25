// @vitest-environment happy-dom
import { afterEach, expect, it } from 'vitest';
import { mount } from '../app/testDom';
import { DRILLS, type Task } from '../store/model';
import { TaskPreview } from './TaskPreview';

const NOTE = 'Close to the frets, one finger each';
const task = (over: Partial<Task>): Task => ({ id: 't', title: 'T', drill: 'none', seconds: 180, note: NOTE, ...over });
let shown: ReturnType<typeof mount>;
const draw = (t: Task) => (shown = mount(<TaskPreview task={t} hist={null} onEdit={() => undefined} />)).el;
const pictures = (el: HTMLElement) => [...el.querySelectorAll('[role=img]')].map((p) => p.getAttribute('aria-label')?.split(':')[0]);
afterEach(() => shown.unmount());

// The line under the title and the body both said the note, one over the other.
it.each(DRILLS.map((d) => d.kind))('says the note once for a %s task', (drill) => {
  for (const extra of [{}, { chords: ['A'] }, { tempo: 80 }]) {
    const text = draw(task({ drill, ...extra })).textContent;
    expect(text?.split(NOTE).length).toBe(2);
    expect(text?.split('80').length).toBe('tempo' in extra ? 2 : 1);
    shown.unmount();
  }
  draw(task({}));
});

it('draws every chord the task works on, and names one with no shape', () => {
  expect(pictures(draw(task({ drill: 'trainer', chords: ['A'] })))).toEqual(['A chord']);
  shown.unmount();
  const el = draw(task({ drill: 'rotation', chords: ['A', 'D', 'Csus9'] }));
  expect(pictures(el)).toEqual(['A chord', 'D chord']);
  expect(el.textContent).toContain('Csus9');
});

it('draws the walk for the Spider drill and for a spider task with no drill, as Practice does', () => {
  for (const t of [task({ drill: 'spider' }), task({ title: 'Spider exercises' })]) {
    expect(pictures(draw(t))[0]).toContain('Fingers 1 to 4');
    shown.unmount();
  }
  expect(pictures(draw(task({ title: 'Scales' })))).toEqual([]);
});

// A set minimum height let the title block shrink under a long note, which then ran on behind the card.
it.each([1, 4, 10])('never holds a block below what it draws, with %i chords', (n) => {
  const blocks = [...(draw(task({ drill: 'rotation', chords: ['A', 'D', 'E', 'G', 'C', 'Em', 'Am', 'Dm', 'E7', 'A7'].slice(0, n) })).firstElementChild?.children ?? [])];
  expect(blocks).toHaveLength(3);
  for (const b of blocks) expect(b.className).toMatch(/^(?!.*max-h-80).*shrink-0/);
});
