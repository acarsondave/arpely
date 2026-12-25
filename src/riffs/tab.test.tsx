// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { finger, type Live } from './model';
import { Fretboard, TabStaff } from './tab';

afterEach(() => void vi.restoreAllMocks());

it('draws fret n in the nth space from the nut, and open strings left of it', () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 338, height: 0 } as DOMRect);
  const { el, unmount } = mount(<Fretboard from={0} to={6} now={{ s: 4, f: 3 }} next={[{ s: 5, f: 0 }]} />);
  const wires = [...el.querySelectorAll('line')].filter((l) => l.getAttribute('x1') === l.getAttribute('x2')).map((l) => Number(l.getAttribute('x1')));
  const dot = (sel: string) => Number(el.querySelector(sel)?.getAttribute('cx'));
  const [nut = 0] = wires;
  expect(wires).toHaveLength(7);
  expect(wires.filter((x) => x < dot('.rf-dot circle'))).toHaveLength(3);
  expect(dot('g[opacity] circle')).toBeLessThan(nut);
  unmount();
});

it('keeps open strings on the board when the neck starts above the nut', () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 338, height: 0 } as DOMRect);
  const { el, unmount } = mount(<Fretboard from={5} to={11} pos={[7, 10]} wrong={{ played: { s: 4, f: 0 }, right: { s: 4, f: 7 }, finger: 1 }} />);
  const edge = Number(el.querySelector('line')?.getAttribute('x1'));
  const played = el.querySelector('.fx-shake');
  expect(Number(played?.getAttribute('cx')) - Number(played?.getAttribute('r'))).toBeGreaterThanOrEqual(0);
  expect(Number(played?.getAttribute('cx'))).toBeLessThan(edge);
  expect(played?.nextElementSibling?.textContent).toBe('0');
  unmount();
});

it.each([[2], [15]])('widens to show a wrong fret %i outside the window, with the hand box still on its frets', (f) => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 338, height: 0 } as DOMRect);
  const { el, unmount } = mount(<Fretboard from={5} to={11} pos={[7, 10]} wrong={{ played: { s: 4, f }, right: { s: 4, f: 7 }, finger: 1 }} />);
  const wires = [...el.querySelectorAll('line')].filter((l) => l.getAttribute('x1') === l.getAttribute('x2')).map((l) => Number(l.getAttribute('x1')));
  const first = Math.min(5, f);
  const num = (e: Element | null | undefined, a: string) => Number(e?.getAttribute(a));
  const played = el.querySelector('.fx-shake');
  expect(num(played, 'cx')).toBeGreaterThan(wires[f - first] ?? NaN);
  expect(num(played, 'cx')).toBeLessThan(wires[f - first + 1] ?? NaN);
  expect(num(played, 'cx') + num(played, 'r')).toBeLessThanOrEqual(338);
  const hand = el.querySelector('rect');
  expect(num(hand, 'x')).toBeCloseTo(wires[7 - first] ?? NaN);
  expect(num(hand, 'x') + num(hand, 'width')).toBeCloseTo(wires[11 - first] ?? NaN);
  unmount();
});

it.each([[5, true], [22, false]])('with a wrong fret at %i, keeps the dots inside their frets and their numbers only where they fit', (f, numbered) => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 288, height: 0 } as DOMRect);
  const { el, unmount } = mount(<Fretboard from={3} to={10} pos={[5, 8]} size="sm" wrong={{ played: { s: 4, f }, right: { s: 4, f: 6 }, finger: 1 }} now={{ s: 4, f: 7, finger: 3 }} />);
  const wires = [...el.querySelectorAll('line')].filter((l) => l.getAttribute('x1') === l.getAttribute('x2')).map((l) => Number(l.getAttribute('x1')));
  const played = el.querySelector('.fx-shake');
  expect(2 * Number(played?.getAttribute('r'))).toBeLessThan((wires[1] ?? 0) - (wires[0] ?? 0));
  expect(!!el.querySelector('.rf-dot text')).toBe(numbered);
  unmount();
});

it('gives an open string no fretting finger', () => {
  expect([finger(0, 2), finger(2, 2), finger(3, 2)]).toEqual([0, 1, 2]);
});

it('places the wrong-note badges when one is added or removed, not on every tick', () => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(320);
  const measured = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(24);
  const notes = [4, 5, 6].map((t) => ({ s: 3, t, f: 5 }));
  const staff = (...wrong: number[]) => {
    const live: Live = Object.fromEntries(wrong.map((i) => [i, { st: 'wrong', was: 7 }]));
    return <TabStaff notes={notes} slots={16} bar={16} size="sm" live={live} label="Tab" />;
  };
  const { el, render, unmount } = mount(staff(0));
  const badges = () => [...el.querySelectorAll<HTMLElement>('[data-note]')].map((b) => [b.dataset.note, b.style.left, b.style.top]);
  const first = badges();
  expect(first).toEqual([['0', expect.stringMatching(/^-?[\d.]+px$/), expect.stringMatching(/^-?[\d.]+px$/)]]);
  measured.mockClear();
  render(staff(0));
  expect(measured).not.toHaveBeenCalled();
  render(staff(0, 1));
  expect(badges()).toHaveLength(2);
  expect(badges()[0]).toEqual(first[0]);
  expect(badges()[1]?.[1]).toMatch(/px$/);
  render(staff(1));
  expect(badges().map(([i]) => i)).toEqual(['1']);
  // Left alone, it sits where it would have with no badge before it.
  const left = badges();
  unmount();
  const fresh = mount(staff(1));
  expect([...fresh.el.querySelectorAll<HTMLElement>('[data-note]')].map((b) => [b.dataset.note, b.style.left, b.style.top])).toEqual(left);
  fresh.unmount();
});
