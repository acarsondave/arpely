import { afterEach, beforeEach, expect, test, vi } from 'vitest';

let session: { type: string };
let speaker: typeof import('./speaker');
beforeEach(async () => {
  session = { type: 'auto' };
  vi.stubGlobal('navigator', { audioSession: session, maxTouchPoints: 5 });
  vi.resetModules();
  speaker = await import('./speaker');
});
afterEach(() => vi.unstubAllGlobals());

test('a sound claims playback, so an iPhone on silent still plays it, until the sounds are over', () => {
  speaker.claimSpeaker();
  expect(session.type).toBe('playback');
  speaker.freeSpeaker();
  expect(session.type).toBe('auto');
});

test('playback is given up for the mic and never claimed while it is on, since Safari would end the track', () => {
  speaker.claimSpeaker();
  speaker.micOn(true);
  expect(session.type).toBe('auto');
  speaker.claimSpeaker();
  expect(session.type).toBe('auto');
});

test('a line still playing when the mic goes off stays audible', () => {
  speaker.micOn(true);
  speaker.claimSpeaker();
  speaker.micOn(false);
  expect(session.type).toBe('playback');
});

test('a Mac, with no silent switch, keeps its ordinary sound route', () => {
  vi.stubGlobal('navigator', { audioSession: session, maxTouchPoints: 0 });
  speaker.claimSpeaker();
  expect(session.type).toBe('auto');
});

test('a sound that says it runs while its clock stands still is reported, not played in silence', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'performance'] });
  const said = expect(speaker.startSpeaker({ state: 'running', currentTime: 0 } as AudioContext)).rejects.toThrow('Sound didn’t start');
  await vi.advanceTimersByTimeAsync(3000);
  await said;
  vi.useRealTimers();
});

test('a browser without audio sessions plays as before', () => {
  vi.stubGlobal('navigator', {});
  expect(() => (speaker.claimSpeaker(), speaker.micOn(true), speaker.freeSpeaker())).not.toThrow();
});
