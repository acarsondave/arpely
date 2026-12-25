import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTheme } from '../app/theme';
import './arrival.css';

/* The stills ship from src/ui/art through the bundler, so each name carries a hash of its bytes: a changed still is a
   new URL the CDN keeps for a year, and the service worker precaches it with the rest of the build. */
const ART = import.meta.glob<string>('./art/*.webp', { eager: true, query: '?url', import: 'default' });
export const DARK = '(prefers-color-scheme: dark)';
export function artSrc(file: string, dark: boolean) {
  const url = ART[`./art/${file}-${dark ? 'dark' : 'light'}.webp`];
  if (!url) throw new Error(`No still named ${file} in src/ui/art`);
  return url;
}

/** How a still arrived (arrival.css): one the browser already held when it mounted shows at once; one that had to
    load fades in once decoded; one that failed stays out and stops the placeholder. One still loading after
    --dur-art-stall has stalled: the placeholder goes and the keys drawn on it come back, so a request that never
    errors can't keep the tuner's pegs hidden. It still fades in if it lands later. */
export type ArtState = 'loading' | 'stalled' | 'cached' | 'loaded' | 'failed';

/** A --dur-* token in ms, read from tokens.css so CSS and this agree. */
function tokenMs(name: string) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const ms = v.endsWith('ms') ? parseFloat(v) : parseFloat(v) * 1000;
  if (!Number.isFinite(ms)) throw new Error(`Art: ${name} is missing from tokens.css`);
  return ms;
}

/** A state left from another file reads as loading this one: the same instance can be handed a new file. */
const stateOf = (s: { file: string; is: ArtState }, file: string) => (s.file === file ? s.is : 'loading');

export function useArtState(file: string) {
  const ref = useRef<HTMLImageElement>(null);
  const [state, setState] = useState<{ file: string; is: ArtState }>({ file, is: 'loading' });
  const mounted = useRef(0);
  // Before the first paint, so a still the browser already holds never shows its placeholder.
  useLayoutEffect(() => {
    mounted.current = performance.now();
    const img = ref.current;
    if (img?.complete && img.naturalWidth > 0) setState({ file, is: 'cached' });
  }, [file]);
  // A launch opens a fresh page, so even a cached still lands a few frames after mount: one inside the wait
  // counts as cached, so repeat visits and offline launches never fade.
  const settle = (is: ArtState) => {
    const quick = is === 'loaded' && performance.now() - mounted.current < tokenMs('--dur-hold-wait');
    setState((s) => (['loading', 'stalled'].includes(stateOf(s, file)) ? { file, is: quick ? 'cached' : is } : s));
  };
  const is = stateOf(state, file);
  useEffect(() => {
    if (is !== 'loading') return;
    const stall = setTimeout(() => setState((s) => (stateOf(s, file) === 'loading' ? { file, is: 'stalled' } : s)), tokenMs('--dur-art-stall'));
    return () => clearTimeout(stall);
  }, [file, is]);
  // Counted once decoded: a large WebP that has loaded can still paint a blank frame. decode() rejecting only
  // means it can't decode ahead; the loaded still paints anyway.
  const onLoad = () => void ref.current?.decode().then(() => settle('loaded'), () => settle('loaded'));
  const onError = () => {
    // Offline before the cache filled, or a missing file: the picture stays out and the screen still works.
    console.error(`Art: the ${file} still failed to load`);
    settle('failed');
  };
  // A theme switch swaps the source; the browser keeps the old still on screen until the new one is in.
  return { ref, is, onLoad, onError };
}

/** Fetches another still ahead of need (in the theme it would show in), so switching to it doesn't pop in.
    On the system theme it follows the OS too: a switch to dark warms the dark still. */
export function useWarmArt(file: string) {
  const theme = useTheme();
  useEffect(() => {
    const warm = (dark: boolean) => {
      const img = new Image();
      img.fetchPriority = 'low'; // behind the still on screen
      img.src = artSrc(file, dark);
    };
    if (theme !== 'system') return warm(theme === 'dark');
    const os = matchMedia(DARK);
    warm(os.matches);
    const change = (e: MediaQueryListEvent) => warm(e.matches);
    os.addEventListener('change', change);
    return () => os.removeEventListener('change', change);
  }, [file, theme]);
}
