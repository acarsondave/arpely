import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chordKey, dispatchKey, pushLayer, type KeyMap } from './shortcuts';

type Target = { tagName: string; isContentEditable?: boolean; getAttribute?: (n: string) => string | null };

function press(key: string, opts: { meta?: boolean; ctrl?: boolean; alt?: boolean; target?: Target } = {}) {
  const prevent = vi.fn();
  const target = opts.target ? { isContentEditable: false, getAttribute: () => null, ...opts.target } : null;
  const ran = dispatchKey({
    key,
    metaKey: !!opts.meta,
    ctrlKey: !!opts.ctrl,
    altKey: !!opts.alt,
    defaultPrevented: false,
    target: target as unknown as EventTarget,
    preventDefault: prevent,
  });
  return { ran, prevented: prevent.mock.calls.length > 0 };
}

const cleanups: (() => void)[] = [];
function layer(map: KeyMap, modal = false) {
  cleanups.push(pushLayer({ current: map }, modal));
}

beforeEach(() => {
  vi.stubGlobal('window', new EventTarget());
});
afterEach(() => {
  cleanups.splice(0).forEach((c) => c());
  vi.unstubAllGlobals();
});

describe('global shortcuts', () => {
  it("keeps the shell's base layer under a page layer that mounted first (a cold load)", () => {
    const page = vi.fn();
    const shell = vi.fn();
    layer({ Escape: page });
    cleanups.push(pushLayer({ current: { Escape: shell } }, false, true));
    press('Escape');
    expect(page).toHaveBeenCalledOnce();
    expect(shell).not.toHaveBeenCalled();
  });

  it('runs a bound key and claims the event', () => {
    const today = vi.fn();
    layer({ '1': today });
    expect(press('1')).toEqual({ ran: true, prevented: true });
    expect(today).toHaveBeenCalledOnce();
  });

  it('spends a key whose every shown control is disabled, so a screen needn’t drop it from its map', () => {
    const el = (keys: string, off: boolean, inert = false) => ({
      getAttribute: (n: string) => (n === 'aria-keyshortcuts' ? keys : n === 'aria-disabled' && off ? 'true' : null),
      closest: () => (inert ? {} : null),
    });
    let shown = [el('R', true), el('Enter', false), el('R', false, true)];
    vi.stubGlobal('document', { querySelectorAll: () => shown });
    const replay = vi.fn();
    const go = vi.fn();
    layer({ r: replay, Enter: go });
    expect(press('r')).toEqual({ ran: true, prevented: true });
    expect(replay).not.toHaveBeenCalled();
    press('Enter');
    expect(go).toHaveBeenCalledOnce();
    shown = [el('R', false)];
    press('r');
    expect(replay).toHaveBeenCalledOnce();
  });

  it('ignores a hidden copy of a control unless every copy is hidden', () => {
    const el = (off: boolean, seen: boolean) => ({
      getAttribute: (n: string) => (n === 'aria-keyshortcuts' ? 'R' : n === 'aria-disabled' && off ? 'true' : null),
      closest: () => null,
      checkVisibility: () => seen,
    });
    let shown = [el(true, false), el(false, true)];
    vi.stubGlobal('document', { querySelectorAll: () => shown });
    const replay = vi.fn();
    layer({ r: replay });
    press('r');
    expect(replay).toHaveBeenCalledOnce();
    // The screen in view disables it; an enabled copy in a hidden pane doesn't bring it back.
    shown = [el(false, false), el(true, true)];
    expect(press('r')).toEqual({ ran: true, prevented: true });
    expect(replay).toHaveBeenCalledOnce();
    shown = [el(true, false)];
    expect(press('r')).toEqual({ ran: true, prevented: true });
    expect(replay).toHaveBeenCalledOnce();
  });

  it('matches letters whatever the case, so Caps Lock or Shift+T still opens the tuner', () => {
    const tuner = vi.fn();
    layer({ t: tuner });
    press('T');
    expect(tuner).toHaveBeenCalledOnce();
  });

  it('leaves ⌘, Ctrl and Alt chords to the browser (⌘1 switches tabs)', () => {
    const today = vi.fn();
    layer({ '1': today });
    expect(press('1', { meta: true }).ran).toBe(false);
    expect(press('1', { ctrl: true }).ran).toBe(false);
    expect(press('1', { alt: true }).ran).toBe(false);
    expect(today).not.toHaveBeenCalled();
  });

  it('ignores keys typed into a field', () => {
    const tuner = vi.fn();
    layer({ t: tuner });
    for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT']) expect(press('t', { target: { tagName } }).ran).toBe(false);
    expect(press('t', { target: { tagName: 'DIV', isContentEditable: true } }).ran).toBe(false);
    expect(tuner).not.toHaveBeenCalled();
  });

  it('lets Space and Enter press the focused button instead of a shortcut', () => {
    const start = vi.fn();
    layer({ Space: start, Enter: start });
    expect(press(' ', { target: { tagName: 'BUTTON' } }).ran).toBe(false);
    expect(press('Enter', { target: { tagName: 'DIV', getAttribute: () => 'switch' } }).ran).toBe(false);
    expect(press(' ', { target: { tagName: 'DIV' } }).ran).toBe(true);
  });

  it('runs Enter, not the control, when the focused control was just pressed with a pointer', () => {
    const start = vi.fn();
    layer({ Enter: start });
    const chip = { tagName: 'BUTTON', isContentEditable: false, getAttribute: () => null, closest: () => chip };
    const next = { ...chip, closest: () => next };
    const at = (type: string, target: object) => {
      const ev = new Event(type);
      Object.defineProperty(ev, 'target', { value: target });
      window.dispatchEvent(ev);
    };
    const enterOn = (target: object) =>
      dispatchKey({ key: 'Enter', metaKey: false, ctrlKey: false, altKey: false, defaultPrevented: false, target: target as unknown as EventTarget, preventDefault: () => undefined });
    at('pointerdown', chip);
    at('focusin', chip);
    expect(enterOn(chip)).toBe(true);
    // Arrows or Tab move focus on: that control is the keyboard's, and Enter presses it, as it does the chip once left.
    at('focusin', next);
    expect(enterOn(next)).toBe(false);
    expect(enterOn(chip)).toBe(false);
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('never lets a dialog’s Enter beat a button clicked inside it, nor a stale click outlive a key', () => {
    const confirm = vi.fn();
    const chip = { tagName: 'BUTTON', isContentEditable: false, getAttribute: () => null, closest: () => chip };
    const at = (type: string) => {
      const ev = new Event(type);
      Object.defineProperty(ev, 'target', { value: chip });
      window.dispatchEvent(ev);
    };
    const enterOn = () => dispatchKey({ key: 'Enter', metaKey: false, ctrlKey: false, altKey: false, defaultPrevented: false, target: chip as unknown as EventTarget, preventDefault: () => undefined });
    layer({ Enter: confirm }, true);
    at('pointerdown');
    at('focusin');
    expect(enterOn()).toBe(false);
    cleanups.splice(0).forEach((c) => c());
    layer({ Enter: confirm });
    at('pointerdown');
    at('focusin');
    // Safari never focuses a clicked button: Tab back to it later is the keyboard's, and Enter presses it.
    press('Tab');
    expect(enterOn()).toBe(false);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('gives an open dialog its keys and blocks the page keys under it', () => {
    const page = vi.fn();
    const close = vi.fn();
    layer({ '1': page, Escape: page });
    layer({ Escape: close }, true);
    press('Escape');
    press('1');
    expect(close).toHaveBeenCalledOnce();
    expect(page).not.toHaveBeenCalled();
  });

  it('falls through a non-modal layer to the keys under it', () => {
    const page = vi.fn();
    layer({ '1': page });
    layer({ Escape: vi.fn() });
    press('1');
    expect(page).toHaveBeenCalledOnce();
  });

  it('stops answering once the layer is removed', () => {
    const today = vi.fn();
    const remove = pushLayer({ current: { '1': today } }, false);
    remove();
    expect(press('1').ran).toBe(false);
  });
});

describe('list chords', () => {
  const chord = (key: string, opts: { meta?: boolean; alt?: boolean; shift?: boolean } = {}) =>
    chordKey({ key, metaKey: !!opts.meta, ctrlKey: false, altKey: !!opts.alt, shiftKey: !!opts.shift, defaultPrevented: false, target: null, preventDefault: () => undefined });

  it('move and undo on the page', () => {
    layer({});
    expect(chord('ArrowDown', { alt: true })).toBe('moveDown');
    expect(chord('z', { meta: true })).toBe('undo');
  });

  it('stand down behind an open dialog or menu', () => {
    layer({});
    layer({ Escape: () => undefined }, true);
    expect(chord('ArrowDown', { alt: true })).toBeNull();
    expect(chord('z', { meta: true })).toBeNull();
  });

  it('leave ⌘⇧Z to redo', () => {
    expect(chord('Z', { meta: true, shift: true })).toBeNull();
  });
});
