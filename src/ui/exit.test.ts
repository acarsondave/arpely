import { afterEach, describe, expect, it, vi } from 'vitest';
import { leave } from './exit';

/** Just enough of a closing overlay's root for `leave` to reach its --exit read. */
function overlay(exit: string) {
  const panel = { className: 'sheet', dataset: {}, animate: () => undefined };
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: (name: string) => (name === '--exit' ? exit : '') }));
  return { querySelector: (sel: string) => (sel === '[data-focus-container]' ? panel : null) } as unknown as HTMLElement;
}

describe('overlay exit', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('fails loudly when a panel class has no --exit to leave by', () => {
    expect(() => leave(overlay(''))).toThrow(/"sheet" has no --exit/);
  });
});
