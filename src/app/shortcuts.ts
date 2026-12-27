import { useLayoutEffect, useRef } from 'react';

/**
 * The one shortcut table: the `?` sheet renders it, so it can't drift from what the keys do.
 * Only keys that work today are listed; each later surface (drill, song chart, lists) adds its
 * group when its handlers ship. Keys as printed on the keycap.
 */
export type ShortcutGroup = { title: string; rows: { keys: string[]; label: string }[] };

export const SHORTCUTS: readonly ShortcutGroup[] = [
  {
    title: 'Anywhere',
    rows: [
      { keys: ['1'], label: 'Today' },
      { keys: ['2'], label: 'Practice' },
      { keys: ['3'], label: 'Songs' },
      { keys: ['4'], label: 'Progress' },
      { keys: ['5'], label: 'Settings' },
      { keys: ['T'], label: 'Tuner' },
      { keys: ['?'], label: 'Keyboard shortcuts' },
      { keys: ['Esc'], label: 'Close or exit' },
    ],
  },
  {
    title: 'Today',
    rows: [
      { keys: ['Space'], label: 'Start Coached' },
      { keys: ['Q'], label: 'Quick' },
      { keys: ['A'], label: 'Add task' },
      { keys: ['⌘', 'Z'], label: 'Undo delete' },
    ],
  },
  {
    title: 'Lists',
    rows: [
      { keys: ['↑', '↓'], label: 'Move selection' },
      { keys: ['↵'], label: 'Open' },
      { keys: ['D'], label: 'I did this' },
      { keys: ['E'], label: 'Edit task' },
      { keys: ['⌥', '↑'], label: 'Move up' },
      { keys: ['⌥', '↓'], label: 'Move down' },
      { keys: ['⌫'], label: 'Delete task' },
      { keys: ['⌘', '↵'], label: 'Save in the editor' },
    ],
  },
  {
    title: 'Tuner',
    rows: [
      { keys: ['P'], label: 'Auto or per string' },
      { keys: ['K'], label: 'Change tuning' },
      { keys: ['R'], label: 'Try the microphone again' },
    ],
  },
  {
    title: 'Checking a song',
    rows: [
      { keys: ['↵'], label: 'It’s right' },
      { keys: ['←', '→'], label: 'Other questions' },
      { keys: ['U'], label: 'Undo' },
    ],
  },
  {
    title: 'Footage',
    rows: [
      { keys: ['Space'], label: 'Play or pause' },
      { keys: ['←', '→'], label: 'Seek' },
      { keys: ['C'], label: 'Hold against earlier' },
      { keys: ['K'], label: 'Keep' },
      { keys: ['S'], label: 'Save a copy' },
      { keys: ['⌫'], label: 'Delete clip' },
    ],
  },
];

/** Handler keys: 'Space', 'Escape', 'Enter', 'ArrowLeft' …; single characters lower-case ('t', '1', '?'). */
export type KeyMap = Partial<Record<string, () => void>>;

type KeyInput = Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'defaultPrevented' | 'target' | 'preventDefault'> & { repeat?: boolean };
type Layer = { map: { current: KeyMap }; modal: boolean; base?: boolean };

const layers: Layer[] = [];

/*
 * The control a pointer last pressed, while it still has focus. Enter on it runs the screen's Enter
 * (Start, Next) instead of pressing it again: a chip just clicked keeps its focus, so arrow keys still
 * move along its group, but the Enter the hint promises still starts. A control reached by keyboard
 * (Tab, arrows) presses on Enter as usual. :focus-visible can't tell these apart: Chromium and WebKit
 * both already match it on a clicked button by the time its keydown runs.
 */
let pointerPressed: EventTarget | null = null;
const notePointer = (e: Event) => {
  const t = e.target as Partial<Element> | null;
  pointerPressed = t?.closest?.('button, a, summary, [role]') ?? null;
};
const noteFocus = (e: Event) => {
  if (e.target !== pointerPressed) pointerPressed = null;
};

const keyName = (key: string) => (key === ' ' ? 'Space' : key.length === 1 ? key.toLowerCase() : key);

/**
 * Whether every live control that shows this key (aria-keyshortcuts) is disabled. Controls under an inert
 * page (a sheet is open) don't count, and a key no control shows is never off.
 */
function offKey(key: string): boolean {
  if (typeof document === 'undefined') return false;
  const want = key.toLowerCase();
  const live = [...document.querySelectorAll('[aria-keyshortcuts]')].filter(
    (el) => !el.closest('[inert]') && (el.getAttribute('aria-keyshortcuts') ?? '').toLowerCase().split(' ').includes(want),
  );
  // A hidden copy (display:none, another layout's pane) must not turn a key off for the screen in view; when
  // every copy is hidden, they all still count, so a disabled action's key stays spent.
  const visible = live.filter((el) => el.checkVisibility?.({ visibilityProperty: true }) !== false);
  const shown = visible.length ? visible : live;
  return shown.length > 0 && shown.every((el) => el.getAttribute('aria-disabled') === 'true');
}

const TEXT_ENTRY = /^(INPUT|TEXTAREA|SELECT)$/;
const PRESSABLE_TAG = /^(BUTTON|A|SUMMARY)$/;
const PRESSABLE_ROLE = /^(button|switch|tab|menuitem|checkbox|radio)$/;

function targetInfo(target: EventTarget | null) {
  if (!target || !('tagName' in target)) return null;
  const el = target as HTMLElement;
  return { typing: el.isContentEditable || TEXT_ENTRY.test(el.tagName), pressable: PRESSABLE_TAG.test(el.tagName) || PRESSABLE_ROLE.test(el.getAttribute('role') ?? '') };
}

/**
 * Routes one keydown to the newest layer that binds it. Returns whether a shortcut ran.
 * Typing in a field and ⌘/Ctrl/Alt chords always belong to the browser; Space and Enter on a
 * focused control press that control, except Enter on one a pointer just pressed (pointerPressed).
 * A modal layer (dialog, sheet) hides every layer below it.
 */
export function dispatchKey(e: KeyInput): boolean {
  // Any other key is the keyboard taking over (Tab, arrows), so a pointer's press stops counting.
  if (e.key !== 'Enter') pointerPressed = null;
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return false;
  // A held Enter is one press: its repeats would answer the next question, and the one after.
  if (e.repeat && e.key === 'Enter') return false;
  const target = targetInfo(e.target);
  if (target?.typing) return false;
  const key = keyName(e.key);
  // Only outside dialogs: a dialog's Enter confirms, and must never fire off a button clicked inside it.
  const clicked = e.target === pointerPressed && !layers.some((l) => l.modal);
  if (target?.pressable && (key === 'Space' || (key === 'Enter' && !clicked))) return false;
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i];
    if (!layer) continue;
    const run = layer.map.current[key];
    if (run) {
      e.preventDefault();
      // A disabled action's key is spent and does nothing: the screen's map needn't drop it to match.
      if (!offKey(key)) run();
      return true;
    }
    if (layer.modal) return false;
  }
  return false;
}

type ChordInput = KeyInput & Pick<KeyboardEvent, 'shiftKey'>;

/**
 * The list chords dispatchKey leaves alone: ⌥↑/⌥↓ move a task, ⌘Z undoes a delete. Like every
 * shortcut they stand down while typing and while a dialog, sheet or menu is open; ⌘⇧Z is redo, not undo.
 */
export function chordKey(e: ChordInput): 'moveUp' | 'moveDown' | 'undo' | null {
  if (e.defaultPrevented || targetInfo(e.target)?.typing || layers.some((l) => l.modal)) return null;
  if (e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
    if (e.key === 'ArrowUp') return 'moveUp';
    if (e.key === 'ArrowDown') return 'moveDown';
  }
  if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'z') return 'undo';
  return null;
}

/** Adds a layer on top; returns its removal. Exposed for tests; components use useShortcuts. */
export function pushLayer(map: { current: KeyMap }, modal: boolean, base = false) {
  const layer: Layer = { map, modal, base };
  // A base layer (the app shell's keys) sits under every page layer, whatever order they mounted in:
  // on a cold load the page's layout effect runs before the shell's, and would otherwise end up below it.
  if (base) layers.splice(layers.filter((l) => l.base).length, 0, layer);
  else layers.push(layer);
  if (layers.length === 1) {
    window.addEventListener('keydown', dispatchKey);
    window.addEventListener('pointerdown', notePointer, true);
    window.addEventListener('focusin', noteFocus, true);
  }
  return () => {
    const i = layers.indexOf(layer);
    if (i >= 0) layers.splice(i, 1);
    if (layers.length === 0) {
      window.removeEventListener('keydown', dispatchKey);
      window.removeEventListener('pointerdown', notePointer, true);
      window.removeEventListener('focusin', noteFocus, true);
      pointerPressed = null;
    }
  };
}

/** Binds keys while mounted. The newest layer wins; `modal` (dialogs, sheets) blocks the layers under it. */
export function useShortcuts(map: KeyMap, { modal = false, enabled = true, base = false }: { modal?: boolean; enabled?: boolean; base?: boolean } = {}) {
  const ref = useRef(map);
  useLayoutEffect(() => {
    ref.current = map;
  });
  useLayoutEffect(() => (enabled ? pushLayer(ref, modal, base) : undefined), [modal, enabled, base]);
}
