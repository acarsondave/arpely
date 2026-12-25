// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Video } from './player';

type Events = { onReady(e: object): void; onStateChange(e: object): void; onAutoplayBlocked(): void };

const ENDED = 0;
const PLAYING = 1;
const BUFFERING = 3;

/** YouTube's player as the page sees it: a seek is only a request, and `reads` stays put until the test moves it. */
const yt = { reads: 0, playVideo: vi.fn(), seekTo: vi.fn(), getCurrentTime: () => yt.reads, getDuration: () => 200, setPlaybackRate() {}, destroy() {} };
let events: Events;
let video: Video;
const state = (data: number) => events.onStateChange({ data, target: yt });

beforeEach(async () => {
  yt.reads = 0;
  vi.stubGlobal('YT', {
    Player: function (_: HTMLElement, opts: { events: Events }) {
      events = opts.events;
      return yt;
    },
  });
  video = new Video();
  video.attach(document.createElement('div'), 'x');
  await Promise.resolve();
  events.onReady({ target: yt });
});
afterEach(() => {
  video.detach();
  vi.unstubAllGlobals();
});

it('notices each time the browser refuses to start, not only the first', () => {
  const heard: boolean[] = [];
  video.subscribe(() => heard.push(video.status.refused));
  video.play();
  events.onAutoplayBlocked();
  video.play();
  events.onAutoplayBlocked();
  expect(heard).toEqual([true, false, true]);
});

it('gives the time it was sent to until the player gets there', () => {
  yt.reads = 27;
  video.seek(90);
  expect(video.time()).toBe(90);
  state(BUFFERING);
  yt.reads = 90;
  video.seek(5);
  yt.reads = 90.4;
  expect(video.time()).toBe(5);
  yt.reads = 5.1;
  expect(video.time()).toBe(5.1);
  yt.reads = 80;
  expect(video.time()).toBe(80);
});

it.each([PLAYING, ENDED])('goes by the player again once it plays or ends, wherever that is (%i)', (to) => {
  yt.reads = 10;
  video.seek(90);
  yt.reads = 12;
  state(to);
  expect(video.time()).toBe(12);
});

it('picks up where it was sent when the player goes before it gets there', () => {
  yt.reads = 27;
  video.seek(90);
  video.detach();
  expect(video.time()).toBe(90);
});
