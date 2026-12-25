import { useEffect, useRef } from 'react';
import { usePortraitPhone } from '../ui/orientation';
import type { SongState } from '../songs/songState';
import { useMyRiffs } from './mine';

/* What turning the phone does to the song's tab. */

/** Asks a phone for landscape where the browser allows it (Android fullscreen or the installed app). */
export function useLandscapeLock(on: boolean) {
  useEffect(() => {
    const o = screen.orientation as ScreenOrientation & { lock?: (to: 'landscape') => Promise<void>; unlock?: () => void };
    if (!on || !o?.lock) return;
    let locked = false;
    let gone = false;
    // A refusal is the normal answer in a browser tab and on iOS (no lock at all): the rotate prompt
    // covers those, so it isn't an error. A lock that lands after we've left is undone at once.
    o.lock('landscape').then(
      () => (gone ? o.unlock?.() : (locked = true)),
      () => undefined,
    );
    return () => {
      gone = true;
      if (locked) o.unlock?.();
    };
  }, [on]);
}

/**
 * Tab upright mid-song: stop and keep the place; back on its side, carry on. iOS can't lock the
 * orientation, so this stands in for it. The phone song screen calls it, not the tab: turning the phone swaps
 * the whole layout and the tab remounts. Only turning the phone acts; switching views, or playing or pausing
 * by hand, drops a pending resume.
 */
export function useRotatePause(s: SongState) {
  const portrait = usePortraitPhone();
  const roll = useMyRiffs().status === 'ready' && s.view === 'tab';
  const live = useRef({ clock: s.clock, roll });
  useEffect(() => {
    live.current = { clock: s.clock, roll };
  });
  const resume = useRef(false);
  const was = useRef(portrait);
  useEffect(() => {
    if (was.current === portrait) return;
    was.current = portrait;
    const { clock: c, roll: on } = live.current;
    if (!on) return;
    if (portrait && c.playing) {
      resume.current = true;
      c.toggle();
    } else if (!portrait && resume.current) {
      resume.current = false;
      if (!c.playing) c.toggle();
    }
  }, [portrait]);
  const playing = s.clock.playing;
  const lastPlaying = useRef(playing);
  const lastView = useRef(s.view);
  useEffect(() => {
    // A hand on play/pause or the view switch since the pause means the player has taken over.
    if (lastView.current !== s.view || (playing && !lastPlaying.current)) resume.current = false;
    lastView.current = s.view;
    lastPlaying.current = playing;
  }, [s.view, playing]);
}
