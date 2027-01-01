// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('./coachVoices.json', () => ({ default: { default: 'v2', voices: { v2: { dir: 'v2.a', bytes: 10, files: 1, preview: 'p-0' } } } }));

/** Safari's deck of files, whose browser answers each line with `problem`, or plays it. */
const deck = vi.hoisted(() => ({ problem: null as Error | null }));
vi.mock('./files', async (real) => ({ ...(await real<typeof import('./files')>()), playsFiles: () => true }));
vi.mock('./coachDeck', () => ({
  FileDeck: class extends EventTarget {
    state = 'running';
    outputLatency = 0;
    onstatechange = null;
    get currentTime() {
      return performance.now() / 1000;
    }
    decodeAudioData = async () => ({ duration: 6 });
  },
  playClips: (_: unknown, __: unknown, ended?: (problem?: Error) => void) => {
    setTimeout(() => ended?.(deck.problem ?? undefined), deck.problem ? 200 : 6000);
    return () => undefined;
  },
}));

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] });
  vi.stubGlobal('AudioContext', class {});
  vi.stubGlobal('fetch', async (url: string) => (url.endsWith('manifest.json') ? { ok: true, json: async () => ({ lines: { intro_changes: [[0, 6000]] } }) } : { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** When the caller is told its line went unsaid, in ms from say(); null if never. */
async function toldAt(problem: Error | null) {
  deck.problem = problem;
  const coach = await import('./coach');
  await coach.loadCoach();
  dispatchEvent(new Event('pointerdown'));
  const from = performance.now();
  let told: number | null = null;
  expect(coach.say(['intro_changes'], { skipped: () => (told = performance.now() - from) })).toBeGreaterThan(6000);
  await vi.advanceTimersByTimeAsync(7000);
  return { told, left: coach.coachLeft() };
}

it('says at once that a line got no sound from the browser, so the count needn’t wait out its silence', async () => {
  const { told, left } = await toldAt(new Error('refused'));
  expect(told).toBeLessThan(1000);
  expect(left).toBe(0);
});

it('leaves a line that plays alone', async () => {
  expect((await toldAt(null)).told).toBeNull();
});
