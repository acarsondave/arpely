// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import type { UserRiff } from '../store/db';
import { RiffDrill } from './Drill';

/** The app's guitar and the mic, in the order the drill uses them. */
const app = vi.hoisted(() => ({ did: [] as string[], opts: undefined as { speed: number; from?: number; loop?: unknown; onEnd: (why?: Error) => void } | undefined, fail: undefined as Error | undefined }));
vi.mock('../audio/player', () => ({
  playScore: async (_score: unknown, opts: NonNullable<typeof app.opts>) => {
    if (app.fail) throw app.fail;
    app.opts = opts;
    app.did.push('play');
    return { pos: () => 2, stop: () => app.did.push('stop') };
  },
}));
vi.mock('../audio/browser', () => ({
  audioInput: { subscribe: () => () => undefined, micInfo: () => null, clock: { now: () => 0, latency: () => 0, click: () => undefined } },
  useInputState: () => ({ status: 'off' }),
  useInputLevel: () => 0,
  useMicLease: () => ({ start: () => app.did.push('mic') }),
}));
vi.mock('../audio/headphonePair', () => ({ useNewPair: () => false, useOnHeadphones: () => false, roundTrip: () => 0, wayToEar: () => 0 }));
vi.mock('../audio/notes', () => ({ useHeardNotes: () => () => 0 }));
vi.mock('../app/utilities', () => ({ useCapo: () => 0 }));
vi.mock('../app/guitarPitch', async (orig) => ({ ...(await orig<typeof import('../app/guitarPitch')>()), useGuitarPitch: () => ({ up: 0, refHz: 440 }) }));
vi.mock('../app/GuitarTag', () => ({ GuitarTag: () => null }));
vi.mock('../store/prefs', async (real) => ({ ...(await real<object>()), getPref: () => Promise.resolve(undefined) }));

const riff: UserRiff = { id: 'r', name: 'Two bars', bpm: 120, slots: 16, bar: 8, beat: 2, notes: [{ s: 0, f: 0, t: 0 }, { s: 0, f: 1, t: 8 }], speed: 60, updatedAt: 0 };
let view: ReturnType<typeof mount>;
const names = () => [...view.el.querySelectorAll('button')].map((b) => b.textContent);
const press = async (name: string) => act(async () => [...view.el.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === name || b.textContent?.startsWith(name))?.click());

beforeEach(() => {
  Object.assign(app, { did: [], opts: undefined, fail: undefined });
  view = mount(<RiffDrill riff={riff} />);
});
afterEach(() => view.unmount());

it('plays the riff at the tempo on screen, and Start stops it before the mic opens', async () => {
  await press('Hear it');
  expect(app.opts?.speed).toBeCloseTo((120 * 0.6) / 60);
  expect(names().some((n) => n?.startsWith('Stop'))).toBe(true);
  await press('Start');
  expect(app.did).toEqual(['play', 'stop', 'mic']);
  expect(names().some((n) => n?.startsWith('Hear it'))).toBe(false);
});

it('stops when the tempo or the loop changes, and plays a looped bar round and round', async () => {
  await press('Hear it');
  await press('Faster');
  expect(app.did).toEqual(['play', 'stop']);
  await act(async () => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'l' })));
  await press('Hear it');
  expect(app.opts).toMatchObject({ from: 0, loop: { from: 0, to: 8 } });
});

it('says why when there is no sound', async () => {
  app.fail = new Error('x');
  await press('Hear it');
  expect(view.el.querySelector('[role=alert]')?.textContent).toBeTruthy();
  expect(names().some((n) => n?.startsWith('Hear it'))).toBe(true);
});
