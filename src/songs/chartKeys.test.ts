import { expect, it } from 'vitest';
import { barForKey } from './chartKeys';
import type { ChartLine } from './timeline';

/** An intro of 3 bars, then a 10-bar verse: lines of 3, 8 and 2. */
const lines = [[0, 3], [3, 11], [11, 13]].map(([from = 0, to = 0]) => ({
  section: 0,
  first: true,
  bars: Array.from({ length: to - from }, (_, i) => ({ index: from + i })),
})) as unknown as ChartLine[];

it('moves through the chart by bar, by line and to the ends of a line', () => {
  expect(barForKey(lines, 2, 'ArrowRight')).toBe(3);
  expect(barForKey(lines, 3, 'ArrowLeft')).toBe(2);
  expect(barForKey(lines, 4, 'ArrowUp')).toBe(1);
  expect(barForKey(lines, 4, 'ArrowDown')).toBe(12);
  expect(barForKey(lines, 5, 'Home')).toBe(3);
  expect(barForKey(lines, 5, 'End')).toBe(10);
});

it('lands on the end of a shorter line', () => {
  expect(barForKey(lines, 10, 'ArrowUp')).toBe(2);
  expect(barForKey(lines, 10, 'ArrowDown')).toBe(12);
});

it('stays put at an edge, so the key is still spent, and leaves other keys alone', () => {
  expect(barForKey(lines, 0, 'ArrowLeft')).toBe(0);
  expect(barForKey(lines, 1, 'ArrowUp')).toBe(1);
  expect(barForKey(lines, 12, 'ArrowRight')).toBe(12);
  expect(barForKey(lines, 12, 'ArrowDown')).toBe(12);
  expect(barForKey(lines, 4, ' ')).toBeUndefined();
});
