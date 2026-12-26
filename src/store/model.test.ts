import { describe, expect, it } from 'vitest';
import { starterPlan } from '../plan/curriculum';
import { dateKey, daysMissed, exportRoutine, parseImport, quickSelection, runsOf, streak, type Task } from './model';

let n = 0;
const id = () => `t${++n}`;
const task = (tid: string): Task => ({ id: tid, title: tid, drill: 'none', seconds: 60, note: '' });

describe('days and the streak', () => {
  it('rolls the day over at local midnight, not UTC', () => {
    expect(dateKey(new Date(2026, 11, 8, 23, 59, 59))).toBe('2026-12-08');
    expect(dateKey(new Date(2026, 11, 9, 0, 0, 0))).toBe('2026-12-09');
  });

  it('counts back from today, or from yesterday while today is still open', () => {
    const days = new Set(['2026-12-05', '2026-12-06', '2026-12-07']);
    expect(streak(days, new Date(2026, 11, 8, 9))).toBe(3);
    expect(streak(new Set([...days, '2026-12-08']), new Date(2026, 11, 8, 23, 59))).toBe(4);
    // One whole day without practice breaks it.
    expect(streak(days, new Date(2026, 11, 9, 0, 1))).toBe(0);
  });

  it('counts the days missed, and none for someone who has not started', () => {
    const at = new Date(2026, 11, 8, 19);
    expect(daysMissed(new Set(), at)).toBe(0);
    expect(daysMissed(new Set(['2026-12-08']), at)).toBe(0);
    expect(daysMissed(new Set(['2026-12-07']), at)).toBe(0);
    expect(daysMissed(new Set(['2026-12-06']), at)).toBe(1);
    expect(daysMissed(new Set(['2026-12-04']), at)).toBe(3);
    expect(daysMissed(new Set(['2026-11-01']), at)).toBe(7);
  });
});

describe('Quick Paths selection', () => {
  it('opens with last time’s picks minus what is done today and what no longer exists', () => {
    const tasks = ['a', 'b', 'c', 'd'].map(task);
    expect(quickSelection(tasks, ['a', 'b', 'gone'], new Set(['b']))).toEqual(['a']);
    expect(quickSelection(tasks, undefined, new Set(['c']))).toEqual(['a', 'b', 'd']);
  });

  it('opens on the open tasks once none of the remembered ones exist', () => {
    const tasks = ['a', 'b', 'c'].map(task);
    expect(quickSelection(tasks, ['split', 'gone'], new Set(['b']))).toEqual(['a', 'c']);
    expect(quickSelection(tasks, [], new Set(['b']))).toEqual([]);
  });
});

describe('importing a routine', () => {
  it('points a syntax error at its line', () => {
    const text = '{\n  "name": "Mine",\n  "tasks": [\n    { "title": "A" minutes: 1 }\n  ]\n}';
    const r = parseImport(text, id);
    expect(r).toMatchObject({ ok: false, line: 4 });
  });

  it('points a broken task at the line it starts on', () => {
    const text = '{\n  "tasks": [\n    { "title": "Warm-up", "minutes": 2 },\n    { "title": "", "minutes": 1 }\n  ]\n}';
    expect(parseImport(text, id)).toEqual({ ok: false, line: 4, message: 'Task 2: needs a title' });
    const drill = '[\n  { "title": "X", "minutes": 1, "drill": "solo" }\n]';
    expect(parseImport(drill, id)).toMatchObject({ ok: false, line: 2 });
  });

  it('reads a valid routine into tasks', () => {
    const r = parseImport('{"name":"Evening","tasks":[{"title":"G ↔ C","drill":"changes","minutes":1,"chords":["G","C"]}]}', id);
    expect(r).toMatchObject({ ok: true, name: 'Evening', tasks: [{ title: 'G ↔ C', drill: 'changes', seconds: 60, chords: ['G', 'C'] }] });
  });

  it('gets back what it exported: split steps stay together and odd lengths keep their seconds', () => {
    const tasks = starterPlan(7, id);
    const back = parseImport(exportRoutine({ id: 'r', name: 'Module 7', chords: [], tasks, createdAt: 0, updatedAt: 0 }), id);
    if (!back.ok) throw new Error(back.message);
    const steps = (list: Task[]) => runsOf(list).map((r) => `${r.title}:${r.tasks.length}`);
    expect(steps(back.tasks)).toEqual(steps(tasks));
    expect(back.tasks.map((t) => t.seconds)).toEqual(tasks.map((t) => t.seconds));
  });

  it('keeps a strum task’s own pattern through a copy, and refuses one it can’t read', () => {
    const six: Task = { ...task('6/8 Strumming 2'), drill: 'pattern', strum: '68.D--UD-D--UD-' };
    const back = parseImport(exportRoutine({ id: 'r', name: 'Module 6', chords: [], tasks: [six], createdAt: 0, updatedAt: 0 }), id);
    expect(back).toMatchObject({ ok: true, tasks: [{ drill: 'pattern', strum: six.strum }] });
    expect(parseImport('[\n  { "title": "X", "drill": "pattern", "minutes": 1, "strum": "DUDU" }\n]', id)).toEqual({ ok: false, line: 2, message: 'Task 1: strum must be a bar of D, U and -, like D-DU-UDU' });
  });

  it('refuses a length under the half minute its message names', () => {
    expect(parseImport('[\n  { "title": "X", "minutes": 0.1 }\n]', id)).toEqual({ ok: false, line: 2, message: 'Task 1: minutes must be a number from 0.5 to 120' });
  });
});
