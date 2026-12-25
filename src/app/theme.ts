import { useSyncExternalStore } from 'react';

export type ThemeChoice = 'system' | 'light' | 'dark';
export const THEME_CHOICES: readonly ThemeChoice[] = ['system', 'light', 'dark'];

// localStorage, not IndexedDB: the choice must be readable synchronously before the first paint,
// or a dark-mode user who picked Light would see a dark flash on every launch.
const KEY = 'arpely.theme';

/** Thrown when the browser refuses storage (blocked cookies, some private modes); the choice still applies until reload. */
export class ThemeNotSavedError extends Error {
  constructor(cause: unknown) {
    super('The theme could not be saved on this device', { cause });
    this.name = 'ThemeNotSavedError';
  }
}

function readSaved(): ThemeChoice {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  } catch {
    // Storage is blocked: nothing was ever saved, so the OS setting is the honest default.
    return 'system';
  }
}

let current: ThemeChoice = readSaved();
const listeners = new Set<() => void>();

/** Sets the html class and the browser chrome colour. public/app/theme-boot.js does the same before first paint. */
function apply(choice: ThemeChoice) {
  const root = document.documentElement;
  root.classList.toggle('light', choice === 'light');
  root.classList.toggle('dark', choice === 'dark');
  // Each meta carries its colour per choice (app/index.html), so no colour is repeated here.
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    const color = meta.getAttribute(`data-${choice}`);
    if (color) meta.setAttribute('content', color);
  });
}

/** Applies at once, then persists. Throws ThemeNotSavedError if the choice can't outlive this tab. */
export function setTheme(choice: ThemeChoice) {
  current = choice;
  apply(choice);
  listeners.forEach((l) => l());
  try {
    if (choice === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch (err) {
    throw new ThemeNotSavedError(err);
  }
}

export function useTheme(): ThemeChoice {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}
