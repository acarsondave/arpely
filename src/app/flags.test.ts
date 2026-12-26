import { describe, expect, it } from 'vitest';
import { readFlags } from './flags';

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('readFlags', () => {
  it('turns a flag on from the address and keeps it, and off again with a minus', () => {
    const store = memory();
    expect(readFlags('?flags=import', store).has('import')).toBe(true);
    expect(readFlags('', store).has('import')).toBe(true);
    expect(readFlags('?flags=-import', store).has('import')).toBe(false);
    expect(readFlags('', store).has('import')).toBe(false);
  });

  it('ignores names it does not know', () => {
    expect([...readFlags('?flags=nope,import', memory())]).toEqual(['import']);
  });
});
