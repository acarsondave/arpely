// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';

vi.mock('../audio/coachVoices.json', () => ({
  default: { default: 'v2', voices: { v2: { dir: 'v2.a', bytes: 10, files: 2, preview: 'p-0' }, v8: { dir: 'v8.b', bytes: 10, files: 2, preview: 'p-0' } } },
}));
const prefs = new Map<string, unknown>([['coachVoiceId', 'v8']]);
vi.mock('../store/prefs', () => ({ getPref: (k: string) => Promise.resolve(prefs.get(k)), setPref: (k: string, v: unknown) => (prefs.set(k, v), Promise.resolve()) }));

/** Cache Storage in memory; the log records the order caches are deleted and opened in. */
const store = new Map<string, Map<string, Response>>();
const log: string[] = [];
let deleteWait = Promise.resolve();
const open = (name: string) => {
  log.push(`open ${name}`);
  if (!store.has(name)) store.set(name, new Map());
  const c = store.get(name) as Map<string, Response>;
  return Promise.resolve({ match: (u: string) => Promise.resolve(c.get(u)), put: (u: string, r: Response) => (c.set(u, r), Promise.resolve()) });
};
vi.stubGlobal('caches', {
  keys: () => Promise.resolve([...store.keys()]),
  has: (n: string) => Promise.resolve(store.has(n)),
  open,
  delete: async (n: string) => {
    await deleteWait;
    log.push(`delete ${n}`);
    return store.delete(n);
  },
});
store.set('coach-v8.b', new Map([['/coach/v8.b/saved', new Response(null)]]));
vi.stubGlobal('fetch', (url: string) => Promise.resolve(new Response(url.endsWith('manifest.json') ? '{"lines":{"p":[[0,900]]}}' : 'x')));

const voices = await import('./coachVoices');
await vi.waitFor(() => expect(voices.activeVoice()?.dir).toBe('v8.b'));


describe('removing a saved voice', () => {
  it('drops its files, moves sessions and the choice to the app’s voice, and a new save waits for the delete', async () => {
    let release: () => void = () => undefined;
    deleteWait = new Promise((r) => (release = r));
    const gone = voices.removeVoice('v8');
    // Sessions stop using it before its files go.
    expect(voices.activeVoice()?.dir).toBe('v2.a');
    const again = voices.chooseVoice('v8');
    await Promise.resolve();
    release();
    await Promise.all([gone, again]);
    expect(log.indexOf('delete coach-v8.b')).toBeLessThan(log.lastIndexOf('open coach-v8.b'));
    expect(voices.coachVoiceId.get()).toBe('v8'); // The save after the removal finished and picked it again.
    expect(store.get('coach-v8.b')?.has('/coach/v8.b/saved')).toBe(true);
    await voices.removeVoice('v8');
    expect(prefs.get('coachVoiceId')).toBe('v2');
    expect(store.has('coach-v8.b')).toBe(false);
  });

  it('leaves the choice on the app’s voice even when the delete fails', async () => {
    await voices.chooseVoice('v8');
    deleteWait = Promise.reject(new Error('busy'));
    await expect(voices.removeVoice('v8')).rejects.toThrow('busy');
    deleteWait = Promise.resolve();
    expect(voices.coachVoiceId.get()).toBe('v2');
  });

  it('never removes the app’s own voice', async () => {
    await voices.removeVoice('v2');
    expect(log.some((l) => l.includes('v2.a'))).toBe(false);
  });
});
