import { afterEach, describe, expect, it, vi } from 'vitest';
import { answerQuiet, dropLegacyScope, othersQuiet } from './update';

const open: BroadcastChannel[] = [];
const channel = (name: string) => {
  const c = new BroadcastChannel(name);
  open.push(c);
  return c;
};
afterEach(() => open.splice(0).forEach((c) => c.close()));

describe('automatic update across tabs', () => {
  it('waits for a busy tab, and goes ahead when every other tab is quiet or none answers', async () => {
    const here = channel('t1');
    answerQuiet(channel('t1'), () => true);
    expect(await othersQuiet(here, 200)).toBe(true);
    answerQuiet(channel('t1'), () => false);
    expect(await othersQuiet(here, 200)).toBe(false);
    expect(await othersQuiet(channel('t2'), 20)).toBe(true);
    expect(await othersQuiet(null)).toBe(true);
  });
});

describe('moving the app to the root', () => {
  it('unregisters the old /app worker and leaves the root one', async () => {
    const reg = (scope: string) => ({ scope, unregister: vi.fn(() => Promise.resolve(true)) });
    const old = reg('https://arpely.com/app');
    const root = reg('https://arpely.com/');
    const regs = [old, root] as unknown as ServiceWorkerRegistration[];
    await dropLegacyScope({ getRegistrations: () => Promise.resolve(regs) });
    expect([old.unregister.mock.calls.length, root.unregister.mock.calls.length]).toEqual([1, 0]);
  });
});
