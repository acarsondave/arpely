import { describe, expect, it } from 'vitest';
import { holdInert } from './inert';

function fakeApp() {
  const attrs = new Map<string, string>();
  return {
    setAttribute: (k: string, v: string) => void attrs.set(k, v),
    removeAttribute: (k: string) => void attrs.delete(k),
    get inert() {
      return attrs.has('inert');
    },
  };
}

describe('modal overlays', () => {
  it('keeps the app out of reach while an overlay is open and gives it back on close', () => {
    const app = fakeApp();
    const release = holdInert(app);
    expect(app.inert).toBe(true);
    release();
    expect(app.inert).toBe(false);
  });

  it('keeps the app inert when a nested overlay closes but the one beneath is still open', () => {
    const app = fakeApp();
    const outer = holdInert(app);
    const inner = holdInert(app);
    inner();
    expect(app.inert).toBe(true);
    // Releasing twice (a re-run effect cleanup) must not free the app early.
    inner();
    expect(app.inert).toBe(true);
    outer();
    expect(app.inert).toBe(false);
  });
});
