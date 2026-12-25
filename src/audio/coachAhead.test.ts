// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';
import type { Prefs } from '../store/db';

vi.mock('./coachVoices.json', () => ({ default: { default: 'v2', voices: { v2: { dir: 'v2.a', bytes: 10, files: 2, preview: 'p-0' } } } }));

// The stored switch and voice, as slow to read as the test says.
let stored = Promise.resolve<boolean | undefined>(undefined);
let voiceRead = Promise.resolve();
vi.mock('../store/prefs', () => ({ getPref: (key: keyof Prefs) => (key === 'coachVoice' ? stored : voiceRead), setPref: () => Promise.resolve() }));
const settle = () => new Promise((ok) => setTimeout(ok));

it('fetches lines before the first tap and decodes them on it, once the line list is there', async () => {
  const clips: string[] = [];
  let decodes = 0;
  let list = Promise.resolve();
  const lines = { session_start: [[0, 2000]], intro_changes: [[0, 3000]] };
  vi.stubGlobal('AudioContext', class {
    state = 'suspended';
    resume = () => Promise.resolve();
    decodeAudioData = () => Promise.resolve({ n: ++decodes });
  });
  vi.stubGlobal('fetch', (url: string) => {
    if (url.endsWith('.m4a')) clips.push(url);
    return Promise.resolve({ ok: true, json: () => list.then(() => ({ lines })), arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) });
  });
  const tapped = await import('./coach');
  await tapped.loadCoach();
  tapped.prepare(() => ['session_start', 'intro_changes']);
  // Not until storage says the coach is on.
  await settle();
  expect(clips).toHaveLength(0);
  await (await import('../app/coachVoice')).coachVoice.ready();
  await settle();
  expect(clips).toHaveLength(2);
  expect(decodes).toBe(0);
  dispatchEvent(new Event('pointerdown'));
  await settle();
  expect(decodes).toBe(2);
  expect(clips).toHaveLength(2); // Not fetched again by the tap.

  // The other order: a tap while the list is still loading.
  vi.resetModules();
  clips.length = 0;
  let arrive = () => {};
  list = new Promise((ok) => (arrive = ok));
  const early = await import('./coach');
  early.wakeCoach();
  // Which line it is depends on the list, so it's settled when that lands.
  early.prepare(() => ['session_start', early.has('intro_changes') ? 'intro_changes' : 'intro_timer']);
  expect(clips).toHaveLength(0);
  arrive();
  await early.loadCoach();
  expect(clips.map((c) => c.split('/').pop())).toEqual(['session_start-0.m4a', 'intro_changes-0.m4a']);
});

/** Asks for a line before any tap with the switch already read, and returns the clips fetched. */
async function askEarly(on: boolean, voice = Promise.resolve()) {
  vi.resetModules();
  stored = Promise.resolve(on);
  voiceRead = voice;
  const clips: string[] = [];
  vi.stubGlobal('AudioContext', vi.fn());
  vi.stubGlobal('fetch', (url: string) => {
    if (url.endsWith('.m4a')) clips.push(url);
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ lines: { session_start: [[0, 2000]] } }), arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) });
  });
  const coach = await import('./coach');
  await coach.loadCoach();
  coach.prepare(() => ['session_start']);
  await (await import('../app/coachVoice')).coachVoice.ready();
  await settle();
  return clips;
}

it('loads nothing before the first tap when the coach is off', async () => {
  expect(await askEarly(false)).toHaveLength(0);
});

it('loads nothing before the first tap until the saved voice is read', async () => {
  let read: () => void = () => undefined;
  const clips = await askEarly(true, new Promise((ok) => (read = ok)));
  expect(clips).toHaveLength(0);
  read();
  await settle();
  expect(clips).toHaveLength(1);
});
