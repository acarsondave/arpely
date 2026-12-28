import { expect, it } from 'vitest';
import { AGAIN_AFTER, asRecall, mergeRecall, remember, Run, type Memory, type Recall } from './recall';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const T = Date.UTC(2026, 11, 1, 18);
const mem = (over: Partial<Memory>): Memory => ({ streak: 1, ease: 2.2, interval: DAY, due: T + DAY, last: T - HOUR, seen: 1, lapses: 0, ...over });

it('waits longer after each right answer on time, and starts over after a miss', () => {
  const one = remember(undefined, true, false, T);
  const two = remember(one, true, false, one.due);
  const three = remember(two, true, false, two.due);
  expect([one, two].map((m) => m.interval / HOUR)).toEqual([20, 72]);
  expect(three.interval).toBeGreaterThan(two.interval * 2);
  const miss = remember(three, false, false, three.due);
  expect(miss).toMatchObject({ streak: 0, lapses: 1, due: three.due + 600_000 });
  expect(remember(miss, true, false, miss.due).interval / HOUR).toBe(20);
});

it('counts a right answer before its time as seen, not as remembered longer, and a slow one for less', () => {
  const one = remember(undefined, true, false, T);
  expect(remember(one, true, false, T + HOUR)).toMatchObject({ streak: 1, due: one.due, seen: 2 });
  const due = remember(one, true, false, one.due);
  const slow = remember(one, true, true, one.due);
  expect(slow.interval).toBeLessThan(due.interval);
  expect(slow.ease).toBeLessThan(due.ease);
});

it('asks what is due first, then the weakest, then new questions from the earliest stage, and what is known last', () => {
  const recall: Recall = { late: mem({ due: T - DAY }), later: mem({ due: T - 2 * DAY }), weak: mem({ lapses: 3 }), strong: mem({ streak: 5 }) };
  const run = new Run([['strong', 'n1', 'weak'], ['late', 'n2', 'later']], recall, T, () => 0.5);
  const order: string[] = [];
  for (let i = 0; i < 6; i++) {
    order.push(run.current);
    run.answer(true, false, T);
  }
  expect(order).toEqual(['later', 'late', 'weak', 'n1', 'n2', 'strong']);
});

it('brings a miss back after a few other questions, and remembers only the first answer to it', () => {
  const ids = Array.from({ length: 12 }, (_, i) => `q${i}`);
  const run = new Run([ids], {}, T);
  const missed = run.current;
  expect(run.answer(false, false, T)).toMatchObject({ lapses: 1 });
  for (let i = 0; i < AGAIN_AFTER; i++) {
    expect(run.current).not.toBe(missed);
    run.answer(true, false, T);
  }
  expect(run.current).toBe(missed);
  expect(run.answer(true, false, T)).toBeNull();
});

it('never asks the same question twice running, whatever is answered', () => {
  for (const wrongEvery of [1, 2, 3, 1000]) {
    const run = new Run([['a', 'b', 'c', 'd', 'e', 'f']], {}, T);
    let last = '';
    for (let i = 1; i < 60; i++) {
      expect(run.current).toBeTruthy();
      expect(run.current).not.toBe(last);
      last = run.current;
      run.answer(i % wrongEvery !== 0, false, T);
    }
  }
});

it('never waits less for a right answer on time, however slow', () => {
  let m = remember(undefined, true, true, T);
  for (let i = 0; i < 12; i++) {
    const next = remember(m, true, true, m.due);
    expect(next.interval).toBeGreaterThan(m.interval);
    m = next;
  }
});

/** A minute a day: how many of 89 questions a player who takes `sec` an answer and misses every `miss`th has met. */
function metAfter(days: number, sec: number, miss: number): number {
  const ids = Array.from({ length: 89 }, (_, i) => `q${i}`);
  const recall: Recall = {};
  let n = 0;
  for (let day = 0; day < days; day++) {
    const now = T + day * DAY;
    const run = new Run([ids], recall, now);
    for (let t = 0; t + sec <= 60; ) {
      const id = run.current;
      const ok = ++n % miss !== 0;
      const m = run.answer(ok, sec > 5, now + t * 1000);
      if (m) recall[id] = m;
      t += sec + (ok ? 0.8 : 2.2);
    }
  }
  return Object.keys(recall).length;
}

it('a daily minute meets every question: in a month when quick, in three when slow and often wrong', () => {
  expect(metAfter(30, 3, 1000)).toBe(89);
  expect(metAfter(90, 7, 4)).toBe(89);
});

it('lets a new question in even when enough is due to fill the line', () => {
  const recall: Recall = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`d${i}`, mem({ due: T - i })]));
  const run = new Run([Object.keys(recall), ['new']], recall, T);
  const first = Array.from({ length: 5 }, () => { const id = run.current; run.answer(true, false, T); return id; });
  expect(first).toContain('new');
});

it('joins two devices by the latest answer to each question, and drops what is not a memory', () => {
  const a = { x: mem({ last: 5 }), y: mem({ last: 9 }) };
  const b = { z: mem({ last: 1 }), x: mem({ last: 7 }), y: mem({ last: 2 }) };
  expect(mergeRecall(a, b)).toEqual({ x: b.x, y: a.y, z: b.z });
  expect(JSON.stringify(mergeRecall(a, b))).toBe(JSON.stringify(mergeRecall(b, a)));
  expect(mergeRecall(a, { x: mem({ last: 1 }) })).toBe(a);
  expect(asRecall({ bad: { streak: 'a' }, nan: mem({ due: NaN }), ok: mem({}) })).toEqual({ ok: mem({}) });
});
