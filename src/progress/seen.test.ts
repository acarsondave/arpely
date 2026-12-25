import { describe, expect, it } from 'vitest';
import { MEDALS_SHIPPED, readSeen, saveSeen } from './seen';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const before = '2026-12-01';

describe('awards seen', () => {
  it('counts only awards earned before the release as seen on first read', () => {
    const s = mem();
    const seen = readSeen(s, [
      { id: 'week', on: before },
      { id: 'first', on: MEDALS_SHIPPED },
    ]);
    expect([...seen]).toEqual(['week']);
    // The saved list is what later reads use.
    expect(readSeen(s, [{ id: 'gate', on: before }]).has('gate')).toBe(false);
  });

  it('keeps an opened award seen across reads', () => {
    const s = mem();
    saveSeen(s, readSeen(s, []).add('gate'));
    expect(readSeen(s, []).has('gate')).toBe(true);
  });

  it('survives missing or failing storage', () => {
    expect(readSeen(null, [{ id: 'first', on: before }]).has('first')).toBe(true);
    const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
    expect(() => saveSeen(full, readSeen(full, []).add('gate'))).not.toThrow();
  });
});
