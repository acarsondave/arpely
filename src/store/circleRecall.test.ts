import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, expect, it, vi } from 'vitest';
import { mergeRecord } from '../account/mergeRecord';
import type { Memory } from '../drills/recall';
import { keepCircle, readCircle } from './circleRecall';

const mem = (last: number): Memory => ({ streak: 1, ease: 2.2, interval: 1, due: 1, last, seen: 1, lapses: 0 });

beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory());
});

it('keeps answers landing together, as from two tabs, without one replacing the other', async () => {
  await Promise.all([keepCircle('a', mem(1)), keepCircle('b', mem(2))]);
  expect(await readCircle()).toEqual({ a: mem(1), b: mem(2) });
});

it('joins what two devices remember, whichever of them wrote last', () => {
  const [here, there] = [{ a: mem(5), b: mem(1) }, { b: mem(3), c: mem(2) }];
  for (const newer of [true, false]) expect(mergeRecord('meta', here, there, newer, 'circle')).toEqual({ a: mem(5), b: mem(3), c: mem(2) });
});
