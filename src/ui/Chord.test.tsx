// @vitest-environment happy-dom
import { afterEach, expect, it } from 'vitest';
import { mount } from '../app/testDom';
import { Chord } from './Chord';

const mounted: (() => void)[] = [];
afterEach(() => mounted.splice(0).forEach((unmount) => unmount()));
/** Each mark as tag@x: a line's x1, a ring's cx, a ✕'s centre (its path starts 4 left of the string). Every mount is unmounted. */
const flagged = (ui: Parameters<typeof mount>[0], sel = '.chord-flag') => {
  const { el, unmount } = mount(ui);
  mounted.push(unmount);
  return [...el.querySelectorAll(sel)].map((e) => `${e.tagName.toLowerCase()}@${Math.round(+(e.getAttribute('x1') ?? e.getAttribute('cx') ?? +(e.getAttribute('d')?.match(/^M([\d.]+)/)?.[1] ?? NaN) + 4))}`);
};
/** String s (0 low E to 5 high e) sits at x 20 + 16s, so a reversed string order fails. */
const at = (s: number) => 20 + 16 * s;

// A close strum's tip marks its strings. G is 320003, D xx0232. A fretted string to check is its line alone; an open one also tints its ring.
it('marks the string a close strum had out of place, on that string, and nothing without a flag', () => {
  expect(flagged(<Chord name="G" />)).toEqual([]);
  expect(flagged(<Chord name="G" flag={{ strings: [5], fix: 'check' }} />)).toEqual([`line@${at(5)}`]);
  expect(flagged(<Chord name="D" flag={{ strings: [1], fix: 'mute' }} />)).toEqual([`path@${at(1)}`]);
  expect(flagged(<Chord name="G" flag={{ strings: [0], fix: 'check' }} />)).toEqual([`line@${at(0)}`]);
  expect(flagged(<Chord name="G" flag={{ strings: [3], fix: 'check' }} />)).toEqual([`line@${at(3)}`, `circle@${at(3)}`]);
  expect(flagged(<Chord name="G" flag={{ strings: [3], fix: 'mute' }} />)).toEqual([`path@${at(3)}`]); // an open string to mute: its ring gives way to the ✕
  expect(flagged(<Chord name="G" flag={{ strings: [3], fix: 'mute' }} />, 'circle:not(.chord-dot)')).toEqual([`circle@${at(2)}`, `circle@${at(4)}`]);
  expect(flagged(<Chord name="D" flag={{ strings: [0, 1], fix: 'mute' }} />)).toEqual([`path@${at(0)}`, `path@${at(1)}`]);
});
