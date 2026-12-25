import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import jolene from '../plan/fixtures/lessons/jolene.json';
import type { ImportRecord } from '../store/lessonSong';
import type { HelperState, Job } from './helperTypes';

/* Rounds against a helper that answers as each test says, with this app's own database behind them. */

type Call = { port: number; method: string; path: string; body: Record<string, unknown> | null; secret: string | null };
const hello = (id = 'pc', paired = true) => ({ app: 'arpely-helper', version: '0', api: 1, needsApi: 1, computer: { id, name: 'Studio' }, paired });
const job = (id: string, state: Job['state']): Job => ({ id, link: 'https://youtu.be/x', video: null, state, refusal: null, question: null, failed: null, tries: 0, again: false, workedSeconds: 0, steps: [], found: {} });
const state = (...jobs: Job[]): HelperState => ({ rev: 1, hold: null, parts: null, ai: { choice: 'gemini', state: 'ready', until: null }, last: null, settings: { startWithComputer: true, tellWhenReady: true }, busyForOther: false, jobs });
const record = (id: string, more: Partial<ImportRecord> = {}): ImportRecord => ({ id, link: 'https://youtu.be/x', place: 1, updatedAt: 1, ...more });
const refuse = (error: string, status = 404) => Response.json({ error }, { status });
const reading = (id: string) => ({ ...jolene, id });

let kept: Map<string, string>;
let calls: Call[];
/** What the helper answers. Undefined is an empty yes. */
let answer: (c: Call) => unknown;
const sent = (method: string, path: string) => calls.filter((c) => c.method === method && c.path === path);
const closed = () => {
  throw new TypeError('Failed to fetch');
};

beforeEach(() => {
  vi.resetModules();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  kept = new Map([['arpely.helper', JSON.stringify({ port: 47631, secret: 's', computer: 'pc' })]]);
  calls = [];
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36', onLine: true, permissions: { query: async () => ({ state: 'granted' }) } });
  vi.stubGlobal('fetch', async (u: string, init: RequestInit) => {
    const url = new URL(u);
    const call = { port: Number(url.port), method: init.method ?? '', path: url.pathname.slice('/v1/'.length), body: init.body ? JSON.parse(init.body as string) : null, secret: (init.headers as Record<string, string>).Authorization ?? null };
    calls.push(call);
    const a = await answer(call);
    return a instanceof Response ? a : Response.json(a ?? {});
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Imported fresh: the modules keep what they know between rounds, as a tab does. */
async function app() {
  const [{ appDb }, { claimDevice }, { round }, helper] = await Promise.all([import('../store/prefs'), import('../account/claim'), import('./runner'), import('./helper')]);
  const d = await appDb();
  return { d, round, helper, signIn: (uid: string) => claimDevice(d, uid), put: (...rs: ImportRecord[]) => d.commit(rs.map((r) => ({ store: 'lessons' as const, key: r.id, value: r }))) };
}

it.each([
  ['a finished lesson', 'ready', 'jobs/my-a/reading'],
  ['the list', 'running', 'state'],
] as const)('puts nothing in the library of someone who signs in while %s is on its way', async (_, is, slow) => {
  const { d, round, signIn, put } = await app();
  await signIn('A');
  await put(record('my-a'));
  answer = async (c) => {
    if (c.path === slow) await signIn('B');
    if (c.path === 'hello') return hello();
    return c.path === 'state' ? state(job('my-a', is)) : reading('my-a');
  };
  expect(await round()).toBeNull();
  expect(await d.getAll('songs')).toEqual([]);
  expect(await d.getAll('lessons')).toEqual([]);
  expect(sent('POST', 'jobs/my-a/stored')).toEqual([]);
});

it('gives the signed-out lessons to the account that took the practice, never to the next one', async () => {
  const { round, signIn } = await app();
  answer = (c) => (c.path === 'hello' ? hello() : state());
  await round();
  const local = kept.get('arpely.library');
  await signIn('A'); // With the helper closed.
  await signIn('B');
  await round();
  expect(sent('POST', 'take')).toEqual([]);
  await signIn('A');
  await round();
  await round();
  expect(sent('POST', 'take').map((c) => c.body)).toEqual([{ from: local, to: 'A' }]);
});

it('doesn’t show one person’s lessons to the next while the helper is closed', async () => {
  const { helper, signIn } = await app();
  await signIn('A');
  answer = (c) => (c.path === 'hello' ? hello() : state(job('my-a', 'running')));
  await helper.askNow();
  expect(helper.viewNow().said?.state.jobs).toHaveLength(1);
  answer = closed;
  await helper.askNow();
  expect(helper.viewNow()).toMatchObject({ reach: 'absent', said: { me: 'A' } });
  await signIn('B');
  await helper.askNow();
  expect(helper.viewNow()).toMatchObject({ reach: 'absent', said: null });
});

it('puts a lesson back with its finished steps, or takes the reading they had become', async () => {
  const { d, round, put } = await app();
  const last = { state: 'running', at: 5, computer: { id: 'pc', name: 'Studio' } };
  await put(record('my-new'), record('my-undone', { last }), record('my-read', { last }), record('my-gone', { last }));
  answer = (c) => {
    if (c.path === 'hello') return hello();
    if (c.path === 'state') return state();
    if (c.path === 'jobs/my-read/reading') return reading('my-read');
    return /my-(read|gone)\/(restore|reading)/.test(c.path) ? refuse('unknown') : {};
  };
  await round();
  expect(sent('POST', 'jobs').map((c) => (c.body?.jobs as { id: string }[]).map((j) => j.id))).toEqual([['my-gone'], ['my-new']]);
  expect(sent('POST', 'jobs/my-undone/restore')).toHaveLength(1);
  expect((await d.getAll('songs')).map((s) => s.id)).toEqual(['my-read']);
});

it('takes in the others when one lesson can’t be handed over or fetched, and in time leaves that one alone', async () => {
  const { d, round, put } = await app();
  await put(record('my-long'), record('my-a'), record('my-b'));
  answer = (c) => {
    if (c.path === 'hello') return hello();
    if (c.path === 'state') return state(job('my-a', 'ready'), job('my-b', 'ready'));
    if (c.path === 'jobs' || c.path === 'jobs/my-a/reading') return refuse('broken', 500);
    return c.path === 'jobs/my-b/reading' ? reading('my-b') : {};
  };
  const first = await round();
  expect(first).toMatchObject({ reach: 'ready' });
  expect((await d.getAll('songs')).map((s) => s.id)).toEqual(['my-b']);
  for (let i = 0; i < 12; i++) await round();
  const r = await round();
  expect(r?.reach === 'ready' && [...r.damaged].sort()).toEqual(['my-a', 'my-long']);
  expect(sent('POST', 'jobs')).toHaveLength(10);
});

it('fetches a reading again when it was cut off on the way', async () => {
  const { d, round, put } = await app();
  await put(record('my-a'));
  let cut = true;
  answer = (c) => {
    if (c.path === 'hello') return hello();
    if (c.path === 'state') return state(job('my-a', 'ready'));
    return c.path.endsWith('/reading') && cut ? new Response('{"reading":1,"id') : reading('my-a');
  };
  await round();
  expect(await d.getAll('songs')).toEqual([]);
  cut = false;
  await round();
  expect(await d.getAll('songs')).toHaveLength(1);
});

it.each(['null', '{}', '<html>'])('calls a helper that answers %s absent, not nothing at all', async (text) => {
  const { helper } = await app();
  answer = (c) => (c.path === 'hello' ? hello() : new Response(text));
  await helper.askNow();
  expect(helper.viewNow().reach).toBe('absent');
});

it('finds its own helper behind someone else’s, and shows the secret to no other', async () => {
  const { round } = await app();
  answer = (c) => {
    if (c.path !== 'hello') return state();
    return c.port === 47632 ? hello('pc', !!c.secret) : hello('theirs', false);
  };
  expect((await round())?.reach).toBe('ready');
  expect(calls.filter((c) => c.secret).every((c) => c.port === 47632)).toBe(true);
  expect(JSON.parse(kept.get('arpely.helper') ?? '')).toMatchObject({ port: 47632 });
});

it('stores one song when two tabs collect it at the same moment', async () => {
  const { d, round, put } = await app();
  await put(record('my-a'));
  answer = (c) => (c.path === 'hello' ? hello() : c.path === 'state' ? state(job('my-a', 'ready')) : reading('my-a'));
  await Promise.all([round(), round(), round()]);
  expect(await d.getAll('songs')).toHaveLength(1);
  expect(await d.getAll('lessons')).toMatchObject([{ id: 'my-a', ended: 'stored' }]);
});

it('never shows the secret to another helper, whatever is asked of it', async () => {
  const { round } = await app();
  const { ask } = await import('./link');
  answer = (c) => (c.path === 'hello' ? hello('someone-else', false) : {});
  expect(await round()).toEqual({ reach: 'unpaired' });
  await ask('GET', 'ai/choices');
  expect(calls.length).toBeGreaterThan(1);
  expect(calls.filter((c) => c.secret)).toEqual([]);
  answer = (c) => (c.path === 'hello' ? hello() : state());
  expect(await round()).toMatchObject({ reach: 'ready' });
});

it('says the helper is not there when its list makes no sense', async () => {
  const { round } = await app();
  const said = vi.spyOn(console, 'error').mockImplementation(() => {});
  answer = (c) => (c.path === 'hello' ? hello() : { ...state(), jobs: [null] });
  expect(await round()).toEqual({ reach: 'absent' });
  said.mockRestore();
});

it('fills in what a lesson came without', async () => {
  const { round } = await app();
  answer = (c) => (c.path === 'hello' ? hello() : { ...state(), jobs: [{ id: 'my-a', link: 'https://youtu.be/x', state: 'running' }] });
  expect(await round()).toMatchObject({ state: { jobs: [{ steps: [], found: {}, workedSeconds: 0 }] } });
});

it('goes on saying how far the lessons are when this browser is full, and stores the song once there is room', async () => {
  const { d, round, put } = await app();
  await put(record('my-a'));
  answer = (c) => (c.path === 'hello' ? hello() : c.path === 'state' ? state(job('my-a', 'ready')) : reading('my-a'));
  const full = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError');
  });
  expect(await round()).toMatchObject({ reach: 'ready', state: { jobs: [{ id: 'my-a' }] }, unsaved: 'quota', damaged: new Set() });
  full.mockRestore();
  expect(await round()).toMatchObject({ unsaved: null });
  expect(await d.getAll('songs')).toHaveLength(1);
});
