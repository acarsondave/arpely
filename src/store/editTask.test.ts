import { describe, expect, it } from 'vitest';
import { draftOf, savedAs, splitDraft, withChords } from './editTask';
import type { Task } from './model';

let n = 0;
const id = () => `t${++n}`;

describe('the "Saves as" split', () => {
  it('saves each changes pair as its own task, grouped under the name', () => {
    const tasks = splitDraft({ title: 'Module 6 Changes', drill: 'changes', seconds: 60, note: '', pairs: [['G', 'C'], ['G', 'D'], ['C', 'D']] }, id);
    expect(tasks.map((t) => [t.title, t.group, t.chords, t.seconds])).toEqual([
      ['G ↔ C', 'Module 6 Changes', ['G', 'C'], 60],
      ['G ↔ D', 'Module 6 Changes', ['G', 'D'], 60],
      ['C ↔ D', 'Module 6 Changes', ['C', 'D'], 60],
    ]);
  });

  it('saves each strum block as its own task with its own length', () => {
    const tasks = splitDraft(
      { title: '6/8 Strumming', drill: 'pattern', seconds: 60, note: '', tempo: 110, blocks: [{ name: 'Pattern 1', seconds: 60 }, { name: 'Pattern 2', seconds: 120 }] },
      id,
    );
    expect(tasks.map((t) => [t.title, t.seconds, t.tempo])).toEqual([
      ['6/8 Strumming · Pattern 1', 60, 110],
      ['6/8 Strumming · Pattern 2', 120, 110],
    ]);
  });

  it('keeps a plain task whole', () => {
    expect(splitDraft({ title: ' Spider walk ', drill: 'none', seconds: 300, note: '' }, id)).toMatchObject([{ title: 'Spider walk', seconds: 300 }]);
  });
});

describe('editing a task', () => {
  const pair: Task = { id: 'p', title: 'Changes · G ↔ C', drill: 'changes', seconds: 60, note: '', chords: ['G', 'C'] };

  it('makes a new task of other chords, named after them', () => {
    expect(withChords(pair, ['F', 'C'], () => 'new')).toEqual({ ...pair, id: 'new', title: 'Changes · F ↔ C', chords: ['F', 'C'] });
    expect(withChords({ ...pair, title: 'Warm hands' }, ['F', 'C'], () => 'new').title).toBe('Warm hands');
  });

  it('keeps the task when the same chords only swap places', () => {
    expect(withChords(pair, ['C', 'G'], () => 'new')).toEqual({ ...pair, title: 'Changes · C ↔ G', chords: ['C', 'G'] });
  });

  it.each<Task>([
    pair,
    { ...pair, title: 'Warm hands', group: 'Module 6', tempo: 70 },
    { id: 'a', title: 'Shapes', drill: 'trainer', seconds: 120, note: '', chords: ['D', 'A'] },
    { id: 'b', title: 'Down-up', drill: 'timing', seconds: 60, note: '', tempo: 70 },
    { id: 'c', title: 'Rock', drill: 'pattern', seconds: 60, note: '' },
    { id: 'd', title: 'Rock · A', drill: 'pattern', seconds: 60, note: '', group: 'Rock', tempo: 95 },
  ])('changes only the note of $title', (task) => {
    expect(savedAs(task, { ...draftOf(task, ''), note: ' Slowly ' })).toEqual([{ ...task, note: 'Slowly' }]);
  });

  it('keeps what it has no field for through a new length, but as a new task', () => {
    const block: Task = { id: 'd', title: 'Rock · A', drill: 'trainer', seconds: 60, note: '', group: 'Rock', chords: ['D'], tempo: 95 };
    const [saved] = savedAs(block, { ...draftOf(block, ''), seconds: 120 });
    expect(saved).toEqual({ ...block, id: saved?.id, seconds: 120 });
    expect(saved?.id).not.toBe('d');
  });

  it('leaves a removed pair and another drill’s chords behind', () => {
    expect(savedAs(pair, { ...draftOf(pair, ''), title: 'Any', pairs: [] })[0]?.chords).toBeUndefined();
    expect(savedAs(pair, { ...draftOf(pair, ''), title: 'Any', drill: 'none' })[0]?.chords).toBeUndefined();
  });

  it('keeps a strum task’s own pattern through a new tempo or name, until the name picks another pattern', () => {
    const strum: Task = { id: 's', title: '6/8 Strumming · 6/8 Strumming 2', drill: 'pattern', seconds: 60, note: '', group: '6/8 Strumming', tempo: 110, strum: '68.D--UD-D--UD-' };
    const save = (d: Partial<ReturnType<typeof draftOf>>) => savedAs(strum, { ...draftOf(strum, ''), ...d }, ['Old faithful', 'My push']);
    expect(save({ tempo: 70 })).toMatchObject([{ tempo: 70, strum: strum.strum }]);
    expect(save({ title: 'Slow lilt' })).toMatchObject([{ title: 'Slow lilt', strum: strum.strum }]);
    expect(save({ title: 'my push' })[0]?.strum).toBeUndefined();
    expect(save({ drill: 'none' })[0]?.strum).toBeUndefined();
    const blocks = [{ name: '6/8 Strumming 2', seconds: 60 }, { name: 'Old faithful', seconds: 60 }];
    expect(save({ title: '6/8 Strumming', blocks }).map((t) => t.strum)).toEqual([strum.strum, undefined]);
    // A block with a name of its own is still this pattern, not the built-in an unknown name plays.
    expect(save({ title: '6/8 Strumming', blocks: [{ name: 'Slow', seconds: 60 }, { name: 'Pattern 2', seconds: 60 }] }).map((t) => t.strum)).toEqual([strum.strum, strum.strum]);
  });

  it('gives the kept id to the first pair only when one is added', () => {
    const ids = savedAs(pair, { ...draftOf(pair, ''), pairs: [['G', 'C'], ['G', 'D']] }).map((t) => t.id);
    expect(ids[0]).toBe('p');
    expect(ids[1]).not.toBe('p');
  });
});
