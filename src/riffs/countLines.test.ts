import { expect, it } from 'vitest';
import { countLines } from './countLines';
import { parseTab } from './parse';

/** The text with its counts on the lines under it, as the paste box draws them. */
function under(text: string) {
  const read = parseTab(text, 'x');
  if (!read.ok) throw new Error(read.error.message);
  return [...countLines(read.riff, read.onsets, text.split('\n')).values()];
}
const six = (low: string) => ['e', 'B', 'G', 'D', 'A'].map((n) => `${n}|${low.replace(/[^|]/g, '-')}`).concat(`E|${low}`).join('\n');

it('counts a bar of eighths under its notes, and on to the end of the bar after the last one', () => {
  expect(under(six('0-0-2-0-3-0-5-4-|0-0-2-0-3-0-----|'))).toEqual(['  1 + 2 + 3 + 4 +  1 + 2 + 3 + 4 +']);
});

it('leaves a tab that has its own count as it is', () => {
  expect(under(`${six('0-0-2-0-3-0-5-4-|')}\n  1 + 2 + 3 + 4 +`)).toEqual([]);
});

it('shortens a triplet’s words where its notes are typed close together', () => {
  const [row] = under(six('0-0-0-0-0-0-0-0-0-0-0-0-|0-0-0-0-0-0-0-0-0-0-0-0-|'));
  expect(row).toMatch(/^ {2}1 t l 2 t l 3 t l 4 t /);
});

it('keeps every beat’s count beside a two-digit fret', () => {
  const [row] = under(six('7-------7--10--7--5--3-------2-------|'));
  expect(row?.match(/\d/g)?.join('')).toBe('12341234');
});
