import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const HELLO = { app: 'arpely-helper', version: '0.1.0', api: 1, needsApi: 1, computer: { id: 'pc', name: 'Studio' }, paired: false };
const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36';
const SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.6 Safari/605.1.15';
let answers: (path: string, method: string) => unknown;
let permission: string;
let asked: string[];

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  const kept = new Map<string, string>();
  asked = [];
  permission = 'prompt';
  answers = () => {
    throw new TypeError('Failed to fetch');
  };
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  vi.stubGlobal('navigator', { userAgent: CHROME, permissions: { query: async () => ({ state: permission }) } });
  vi.stubGlobal('fetch', async (url: string, init: { method: string }) => {
    asked.push(url);
    return Response.json(answers(new URL(url).pathname.slice('/v1/'.length), init.method));
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The view after one question. */
async function reach() {
  const { askNow, viewNow } = await import('./helper');
  await askNow();
  return viewNow().reach;
}

it('asks nothing of the computer in a browser that was never connected', async () => {
  const { startHelper } = await import('./helper');
  startHelper();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(asked).toEqual([]);
});

it('tells a helper that isn’t running from one the browser won’t let it reach', async () => {
  expect(await reach()).toBe('absent');
  permission = 'denied';
  expect(await reach()).toBe('blocked');
});

it('knows Safari can’t, without trying', async () => {
  vi.stubGlobal('navigator', { userAgent: SAFARI });
  expect(await reach()).toBe('unsupported');
  expect(asked).toEqual([]);
});

it.each([
  [{ paired: false }, 'unpaired'],
  [{ api: 0 }, 'old'],
  [{ needsApi: 2 }, 'ahead'],
])('says what stands between them: %o is %s', async (change, is) => {
  answers = () => ({ ...HELLO, paired: true, ...change });
  expect(await reach()).toBe(is);
});

it('is not fooled by another program on the same address', async () => {
  answers = () => ({ app: 'something-else' });
  expect(await reach()).toBe('absent');
  expect(asked).toHaveLength(3);
});

it.each([
  ['Safari', SAFARI],
  ['Chrome on an iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0 Mobile/15E148 Safari/604.1'],
])('says %s can’t when asked to connect', async (_, userAgent) => {
  vi.stubGlobal('navigator', { userAgent, permissions: { query: async () => ({ state: 'prompt' }) } });
  const { connect, viewNow } = await import('./helper');
  await connect('Safari');
  expect(viewNow()).toMatchObject({ reach: 'unsupported', pairing: 'no' });
  expect(asked).toEqual([]);
});

it('connects though a look goes unanswered, and in a browser that keeps nothing', async () => {
  const no = () => {
    throw new DOMException('off', 'SecurityError');
  };
  vi.stubGlobal('localStorage', { getItem: no, setItem: no, removeItem: no });
  let looks = 0;
  answers = (path) => {
    if (path === 'hello') return HELLO;
    if (path === 'pair') return { pairing: 'p1' };
    if (path === 'pair/p1' && looks++ === 0) throw new TypeError('Failed to fetch');
    return { state: 'allowed', secret: 's' };
  };
  const { connect } = await import('./helper');
  const { connected } = await import('./link');
  const done = connect('Chrome');
  await vi.advanceTimersByTimeAsync(5000);
  expect(connected()).toBe(true);
  await done;
});

it.each([{}, { secret: 'old', computer: 'before' }])('goes on waiting for the helper’s window after a reload, whatever it had before: %o', async (had) => {
  localStorage.setItem('arpely.helper', JSON.stringify({ port: 47631, pairing: 'p1', ...had }));
  let state = 'waiting';
  answers = (path) => (path === 'hello' ? HELLO : state === 'waiting' ? { state } : { state, secret: 's' });
  const { startHelper, viewNow } = await import('./helper');
  const { known } = await import('./link');
  startHelper();
  await vi.advanceTimersByTimeAsync(3000);
  expect(viewNow().pairing).toBe('waiting');
  state = 'allowed';
  await vi.advanceTimersByTimeAsync(3000);
  expect(known()).toMatchObject({ secret: 's', computer: 'pc' });
  expect(asked.some((u) => u.endsWith('/pair'))).toBe(false);
});

it('says when the helper’s window is busy with another browser', async () => {
  vi.stubGlobal('fetch', async (url: string) => (url.endsWith('/hello') ? Response.json(HELLO) : Response.json({ error: 'busy' }, { status: 409 })));
  const { connect, viewNow } = await import('./helper');
  await connect('Chrome');
  expect(viewNow().pairing).toBe('busy');
});

it.each(['refused', 'expired'] as const)('says so when connecting is %s, and can be asked again', async (state) => {
  answers = (path) => (path === 'hello' ? HELLO : path === 'pair' ? { pairing: 'p1' } : { state });
  const { connect, viewNow } = await import('./helper');
  await connect('Chrome');
  expect(viewNow().pairing).toBe(state);
  const before = asked.length;
  await connect('Chrome');
  expect(asked.length).toBeGreaterThan(before);
});

it('asks more often while someone is looking', async () => {
  localStorage.setItem('arpely.helper', JSON.stringify({ port: 47631, secret: 's', computer: 'pc' }));
  answers = (path) => (path === 'hello' ? HELLO : {});
  const { startHelper, watch } = await import('./helper');
  const stop = startHelper();
  await vi.advanceTimersByTimeAsync(500);
  asked = [];
  await vi.advanceTimersByTimeAsync(5000);
  expect(asked).toEqual([]);
  const leave = watch();
  await vi.advanceTimersByTimeAsync(5000);
  expect(asked.length).toBeGreaterThanOrEqual(4);
  leave();
  stop();
});

it('doesn’t ask the person again when a helper that knows this browser was only closed', async () => {
  localStorage.setItem('arpely.helper', JSON.stringify({ secret: 's', computer: 'pc' }));
  const paths: string[] = [];
  answers = (path) => (paths.push(path), path === 'hello' ? { ...HELLO, paired: true } : { error: 'broken' });
  const { connect, viewNow } = await import('./helper');
  await connect('Chrome');
  expect(paths.filter((p) => p.startsWith('pair'))).toEqual([]);
  expect(viewNow().pairing).toBe('no');
});

it.each([
  [{ api: 0 }, 'old'],
  [{ needsApi: 2 }, 'ahead'],
])('says so before asking to connect to a helper it can’t work with: %o is %s', async (change, is) => {
  const paths: string[] = [];
  answers = (path) => (paths.push(path), { ...HELLO, ...change });
  const { connect, viewNow } = await import('./helper');
  await connect('Chrome');
  expect([viewNow().reach, viewNow().pairing, paths.includes('pair')]).toEqual([is, 'no', false]);
});

it.each([
  ['pair', {}],
  ['pair/p1', {}],
  ['pair/p1', { state: 'allowed' }],
])('says so when the answer to %s makes no sense: %o', async (at, answer) => {
  answers = (path) => (path === 'hello' ? HELLO : path === at ? answer : { pairing: 'p1' });
  const { connect, viewNow } = await import('./helper');
  const { connected } = await import('./link');
  await connect('Chrome');
  expect([viewNow().pairing, connected()]).toEqual(['failed', false]);
});

it('asks nothing of a helper that was never found', async () => {
  const { ask, NoHelper } = await import('./link');
  await expect(ask('GET', 'ai/choices')).rejects.toBeInstanceOf(NoHelper);
  expect(asked).toEqual([]);
});

it('starts in a tab that was open while another one was let in', async () => {
  answers = (path) => (path === 'hello' ? HELLO : {});
  const { joinOtherTab, startHelper } = await import('./helper');
  startHelper();
  joinOtherTab();
  await vi.advanceTimersByTimeAsync(500);
  expect(asked).toEqual([]);
  localStorage.setItem('arpely.helper', JSON.stringify({ port: 47631, secret: 's', computer: 'pc' }));
  joinOtherTab();
  await vi.advanceTimersByTimeAsync(500);
  expect(asked.length).toBeGreaterThan(0);
});

it('counts a computer as set up once an AI is chosen, and doesn’t doubt it before the helper has answered', async () => {
  const { isSetUp, viewNow } = await import('./helper');
  const said = (choice: string | null) => ({ ...viewNow(), said: { state: { ai: { choice } } } }) as never;
  expect(isSetUp(viewNow())).toBe(false);
  localStorage.setItem('arpely.helper', JSON.stringify({ port: 47631, secret: 's', computer: 'pc' }));
  expect([isSetUp(viewNow()), isSetUp(said(null)), isSetUp(said('gemini'))]).toEqual([true, false, true]);
});
