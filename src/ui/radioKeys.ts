import type { KeyboardEvent } from 'react';

/**
 * Arrow keys for a radiogroup laid out `across` to a row: they move and select, like native radios, and Home/End go to
 * the ends. preventDefault keeps them from also running the screen's own arrow shortcuts (shortcuts.ts dispatchKey).
 */
export const radioKeys = (across: number) => (e: KeyboardEvent<HTMLElement>) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const radios = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')];
  const at = radios.findIndex((r) => r === e.target);
  const steps: Record<string, number> = { ArrowLeft: at - 1, ArrowRight: at + 1, ArrowUp: at - across, ArrowDown: at + across, Home: 0, End: radios.length - 1 };
  const to = steps[e.key];
  if (at < 0 || to === undefined) return;
  e.preventDefault();
  radios[to]?.focus();
  radios[to]?.click();
};
