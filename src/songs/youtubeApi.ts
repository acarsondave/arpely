/* YouTube's IFrame API: the parts of it we use, and its script, fetched on first use. */

export type YTPlayer = {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  setPlaybackRate(rate: number): void;
  destroy(): void;
};
type YTEvent = { data: number; target: YTPlayer };
type YTApi = {
  Player: new (
    el: HTMLElement,
    opts: {
      videoId: string;
      host: string;
      width: string;
      height: string;
      playerVars: Record<string, number>;
      events: { onReady: (e: YTEvent) => void; onStateChange: (e: YTEvent) => void; onError: (e: YTEvent) => void; onAutoplayBlocked: () => void };
    },
  ) => YTPlayer;
};
declare global {
  interface Window {
    YT?: YTApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

/** Past this, a script or player that hasn't answered is reported as failed rather than left spinning. */
export const LOAD_MS = 15000;

let api: Promise<YTApi> | null = null;
export function loadApi(): Promise<YTApi> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  api ??= new Promise<YTApi>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('YouTube did not load')), LOAD_MS);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      clearTimeout(timer);
      if (window.YT) resolve(window.YT);
    };
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.onerror = () => {
      clearTimeout(timer);
      reject(new Error('YouTube did not load'));
    };
    document.head.append(tag);
  }).catch((e: unknown) => {
    // A failed fetch (offline, blocked) is tried again next time rather than cached.
    api = null;
    throw e;
  });
  return api;
}
