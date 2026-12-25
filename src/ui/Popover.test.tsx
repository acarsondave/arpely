// @vitest-environment happy-dom
import { act, useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { Popover } from './Popover';

// The closing copy's animation is exit.test.ts's subject; here only the menu itself matters.
vi.mock('./exit', () => ({ ExitGhost: () => null }));

/** An opener that only ever opens, as Today's title and the routine manager's rows do. */
function Opener() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <button type="button" id="opener" onClick={(e) => setAnchor(e.currentTarget)}>
        <span id="label">Module 1</span>
      </button>
      <button type="button" id="other">Other</button>
      <Popover anchor={anchor} onClose={() => setAnchor(null)} label="Routines" role="menu">
        <button type="button" role="menuitem">Item</button>
      </Popover>
    </>
  );
}

let ui: ReturnType<typeof mount>;
const el = (id: string) => document.getElementById(id) as HTMLElement;
const open = () => document.querySelector('[role=menu]') !== null;
const down = (target: HTMLElement) => target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
/** A pointer's click counts presses in `detail`; a key's has none. */
const click = (target: HTMLElement, detail = 1) => target.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
const press = (target: HTMLElement) =>
  act(() => {
    down(target);
    click(target);
  });

beforeEach(() => {
  ui = mount(<Opener />);
});
afterEach(() => ui.unmount());

it('closes on a second press of its opener, and opens again on the next', () => {
  press(el('label'));
  expect(open()).toBe(true);
  press(el('label'));
  expect(open()).toBe(false);
  press(el('opener'));
  expect(open()).toBe(true);
});

it('closes from the keyboard on its opener, which clicks without a press', () => {
  press(el('opener'));
  act(() => void click(el('opener'), 0));
  expect(open()).toBe(false);
});

it('still closes on Esc and on a press elsewhere, and gives focus back', () => {
  el('opener').focus();
  press(el('opener'));
  act(() => void document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
  expect(open()).toBe(false);
  expect(document.activeElement).toBe(el('opener'));
  press(el('opener'));
  press(el('other'));
  expect(open()).toBe(false);
});

it('stays open when the long press that opened it lets go', () => {
  act(() => {
    down(el('opener'));
    click(el('opener'), 0);
  });
  act(() => void click(el('opener')));
  expect(open()).toBe(true);
});
