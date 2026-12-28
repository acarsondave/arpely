// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest';

vi.mock('../app/coachVoices', () => ({ activeVoice: () => ({ dir: voice.dir }) }));
vi.mock('./coach', () => ({ bookLine: (words: unknown[], inSec: number, stepSec: number) => (said.push([words.length, inSec, stepSec]), speaker.wait) }));
vi.mock('./coachFiles', () => ({ readClip: (dir: string, name: string) => (asked.push(`${dir}/${name}`), files.there ? Promise.resolve(new ArrayBuffer(8)) : Promise.reject(new Error('offline'))) }));
const { voice, speaker, files, asked, said } = vi.hoisted(() => ({ voice: { dir: 'v8.abc' }, speaker: { wait: 0 as number | null }, files: { there: true }, asked: [] as string[], said: [] as number[][] }));

const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

beforeEach(() => {
  vi.resetModules();
  asked.length = said.length = 0;
  Object.assign(files, { there: true });
  voice.dir = 'v8.abc';
  speaker.wait = 0;
  vi.stubGlobal('OfflineAudioContext', class { decodeAudioData = async () => ({}); });
});

it('counts in the voice in use, and says how long the beats must wait for it', async () => {
  const { loadCount, sayCount } = await import('./coachCount');
  loadCount();
  await flush();
  expect(asked.map((u) => u.split('/')[1])).toEqual(['v8-three', 'v8-two', 'v8-one']);
  speaker.wait = 0.35;
  expect(sayCount(400, 600)).toBe(350);
  expect(said).toEqual([[3, 0.4, 0.6]]);
});

it('holds nothing up when it cannot be heard: files missing, another voice picked since, no sound yet', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const { loadCount, sayCount } = await import('./coachCount');
  files.there = false;
  loadCount();
  await flush();
  expect(sayCount(400, 600)).toBeNull();
  files.there = true;
  loadCount();
  await flush();
  voice.dir = 'v2.abc';
  expect(sayCount(400, 600)).toBeNull();
  expect(said).toEqual([]);
  voice.dir = 'v8.abc';
  speaker.wait = null;
  expect(sayCount(400, 600)).toBeNull();
});
