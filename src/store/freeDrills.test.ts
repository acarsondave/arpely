import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mergeDay } from '../account/mergeDay';
import { exportPractice, importPractice, parsePractice } from '../account/practiceFile';
import { awardsView } from '../progress/awards';
import { progressView } from '../progress/derive';
import { historyView } from '../progress/history';
import { todayView } from '../today/derive';
import { openDb } from './db';
import { freeMarkId, freeTask, marksOf } from './freeDrills';
import { Library } from './library';
import type { Task } from './model';

const task = (id: string): Task => ({ id, title: id, drill: 'none', seconds: 60, note: '' });
const at = (h: number) => new Date(2026, 11, 8, h);
const DAY = '2026-12-08';

beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()));

/** A library with a two-task routine and spider played twice from Any drill today. */
async function played(name = 'free') {
  const db = await openDb(name);
  const lib = new Library(() => Promise.resolve(db));
  await lib.load();
  await lib.createRoutine({ name: 'R', chords: [], tasks: [task('a'), task('b')] });
  await lib.markDone([freeMarkId('spider', 1)], { at: at(10), seconds: 300 });
  await lib.markDone([freeMarkId('spider', 2)], { at: at(11), seconds: 120 });
  return { db, lib };
}

describe('a drill played from Any drill', () => {
  it('keeps the day in the streak and its minutes, across a reload, and ticks nothing', async () => {
    const { db } = await played();
    const again = new Library(() => Promise.resolve(db));
    await again.load();
    const v = todayView(again.get(), at(11));
    expect([v.streak, v.week.find((d) => d.today)?.minutes, v.done.size, v.next?.title, v.secondsLeft]).toEqual([1, 7, 0, 'a', 120]);
    // Its undo has no row to sit on, so U must not take it away unseen.
    expect(v.recent).toBeNull();
  });

  it('is one named row in History, outside the routine’s count', async () => {
    const { lib } = await played();
    const only = historyView(lib.get(), at(12)).days[0];
    expect([only?.done, only?.of, only?.minutes]).toEqual([0, 0, 7]);
    expect(only?.results.map((r) => [r.title, r.drill, r.seconds, r.text])).toEqual([['Spider', 'spider', 420, null]]);
    const a = lib.get().routines[0]?.tasks[0]?.id ?? '';
    await lib.markDone([a], { at: at(12) });
    const both = historyView(lib.get(), at(12)).days[0];
    expect([both?.done, both?.of, both?.results.length]).toEqual([1, 2, 2]);
  });

  it('counts in its own lane, and pays a repeat once', async () => {
    const { lib } = await played();
    const v = progressView(lib.get(), at(12));
    expect([v.streak, v.seconds.all, v.week[1]?.lanes?.picking]).toEqual([1, 420, 420]);
    const awards = awardsView(lib.get(), at(12));
    expect([awards.points, awards.earned[0]?.proof?.chip]).toEqual([1, 'Spider']);
  });

  it('survives an export and import, and importing twice adds nothing', async () => {
    const { db, lib } = await played();
    const file = parsePractice(JSON.stringify(await exportPractice(db)));
    const other = await openDb('other');
    await importPractice(other, file);
    expect(await other.get('days', DAY)).toEqual(lib.get().days.get(DAY));
    expect((await importPractice(other, file)).changed).toBe(0);
  });

  it('adds up what two devices played, however often they merge', () => {
    const day = (n: number, seconds: number) => ({ date: DAY, marks: { [freeMarkId('spider', n)]: { at: n, seconds } } });
    const merged = mergeDay(day(1, 300), day(2, 120));
    expect(mergeDay(day(2, 120), merged)).toEqual(merged);
    expect(merged && marksOf(merged)).toEqual([['free-spider', { at: 2, seconds: 420 }]]);
  });

  it('keeps a play from each device when both changed the day since they last matched, and one cleared stays cleared', () => {
    const plays = (...ns: number[]) => ({ date: DAY, marks: Object.fromEntries(ns.map((n) => [freeMarkId('spider', n), { at: n, seconds: 60 }])) });
    expect(mergeDay(plays(1, 2), plays(1, 3), plays(1))).toEqual(plays(1, 2, 3));
    expect(mergeDay(plays(2), plays(1, 3), plays(1))).toEqual(plays(2, 3));
  });

  it('never takes a routine task’s id for a drill', () => {
    expect([freeTask('free-spider')?.title, freeTask('free-spider-12')?.id]).toEqual(['Spider', 'free-spider']);
    expect(['free-play', 'free-spider-walk', 'spider', 'free-'].map(freeTask)).toEqual([null, null, null, null]);
  });
});
