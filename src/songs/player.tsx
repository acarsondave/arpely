import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { LOAD_MS, loadApi, type YTPlayer } from './youtubeApi';

/*
 * The YouTube player behind Play along, Lesson and the timing editor, through YouTube's IFrame API
 * (the only supported way to read the playback time). The script is fetched on first use, never at
 * start-up, so the app and the chart still load offline. The video keeps the clock: this only mirrors
 * what the player reports, so YouTube's own controls and our transport can't disagree.
 */

/** blocked: the owner allows no embedding (YouTube errors 101/150). gone: removed or private. load: no answer. */
export type VideoFailure = 'blocked' | 'gone' | 'load';
/** `ended` holds until it plays again. `refused`: the browser wouldn't start it without a tap on the video. */
export type VideoStatus = { phase: 'loading' | 'ready' | 'failed'; failure?: VideoFailure; playing: boolean; buffering: boolean; duration: number; ended: boolean; refused: boolean };

const ENDED = 0;
const PLAYING = 1;
const BUFFERING = 3;

const IDLE = { phase: 'loading', failure: undefined, playing: false, buffering: false, ended: false, refused: false } as const;

export class Video {
  private player: YTPlayer | null = null;
  private building: YTPlayer | null = null;
  private videoId = '';
  /** Where to pick up when the slot remounts (theater, a mode switch back). */
  private resumeAt = 0;
  /** What the player read when it was last sought, until it catches up: that takes up to a second if it was still buffering. */
  private before: number | null = null;
  private rate = 1;
  private token = 0;
  private listeners = new Set<() => void>();
  status: VideoStatus = { ...IDLE, duration: 0 };

  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };

  private set(next: Partial<VideoStatus>) {
    this.status = { ...this.status, ...next };
    this.listeners.forEach((cb) => cb());
  }

  /** Builds a player in `el` for `videoId`; the same video picks up where it was. */
  attach(el: HTMLElement, videoId: string) {
    this.detach();
    if (videoId !== this.videoId) this.resumeAt = 0;
    this.videoId = videoId;
    const token = ++this.token;
    const target = document.createElement('div');
    el.replaceChildren(target);
    const fail = (failure: VideoFailure) => token === this.token && this.set({ phase: 'failed', failure, playing: false, buffering: false });
    const timer = setTimeout(() => fail('load'), LOAD_MS);
    loadApi().then(
      (YT) => {
        if (token !== this.token) return;
        // Its methods only exist once it's ready, so it is the player only from onReady on.
        this.building = new YT.Player(target, {
          videoId,
          host: 'https://www.youtube-nocookie.com',
          width: '100%',
          height: '100%',
          playerVars: { playsinline: 1, rel: 0, start: Math.floor(this.resumeAt) },
          events: {
            onReady: (e) => {
              clearTimeout(timer);
              this.player = e.target;
              if (token !== this.token) return;
              e.target.setPlaybackRate(this.rate);
              this.set({ phase: 'ready', duration: e.target.getDuration() });
            },
            onStateChange: (e) => {
              if (token !== this.token) return;
              const duration = e.target.getDuration();
              const playing = e.data === PLAYING || e.data === BUFFERING;
              if (e.data === PLAYING || e.data === ENDED) this.before = null;
              this.set({ playing, buffering: e.data === BUFFERING, duration: duration || this.status.duration, ended: e.data === ENDED || (this.status.ended && !playing), refused: false });
            },
            onAutoplayBlocked: () => void (token === this.token && this.set({ refused: true })),
            onError: (e) => {
              clearTimeout(timer);
              fail(e.data === 101 || e.data === 150 ? 'blocked' : e.data === 100 ? 'gone' : 'load');
            },
          },
        });
      },
      () => {
        clearTimeout(timer);
        fail('load');
      },
    );
  }

  detach() {
    this.token++;
    if (this.player) this.resumeAt = this.time();
    this.building?.destroy();
    this.building = null;
    this.player = null;
    this.before = null;
    this.set(IDLE);
  }

  /** Current playback time in video seconds; where it is going while a seek lands, or will resume while there is no player. */
  time() {
    const at = this.player?.getCurrentTime() ?? this.resumeAt;
    if (this.before !== null && Math.abs(at - this.before) < Math.abs(at - this.resumeAt)) return this.resumeAt;
    this.before = null;
    return at;
  }
  play() {
    if (this.status.refused) this.set({ refused: false });
    this.player?.playVideo();
  }
  pause() {
    this.player?.pauseVideo();
  }
  seek(seconds: number) {
    const to = Math.max(0, seconds);
    this.resumeAt = to;
    this.before = this.player?.getCurrentTime() ?? null;
    this.player?.seekTo(to, true);
  }
  setRate(rate: number) {
    this.rate = rate;
    this.player?.setPlaybackRate(rate);
  }
}

/** One player per screen, torn down with it. */
export function useVideo() {
  const [video] = useState(() => new Video());
  useEffect(() => () => video.detach(), [video]);
  const status = useSyncExternalStore(video.subscribe, () => video.status);
  return { video, status };
}

/** The element the iframe lives in. React never renders children into it; the player owns them. */
export function VideoHost({ video, videoId, className = '' }: { video: Video; videoId: string; className?: string }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (el.current) video.attach(el.current, videoId);
    return () => video.detach();
  }, [video, videoId]);
  return <div ref={el} className={`absolute inset-0 [&>iframe]:size-full ${className}`} />;
}
