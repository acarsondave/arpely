import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { chartAt, follows, videoAt } from './anchors';
import { useVideo } from './player';
import { navigate, ROUTES } from '../app/router';
import { useShortcuts } from '../app/shortcuts';
import type { Song } from '../plan/songs';
import { chordsOf, nextChord, partAt } from '../plan/barChords';
import type { Mode, PaceValue } from './parts';
import { strumFor } from './strum';
import { barAt, fmt, inBar, sectionSpan, timeline, timeOfBar, type ChartLine } from './timeline';
import { besideOf, useBeside } from './useBeside';
import { useChartClock } from './useChartClock';
import type { Follow } from './useFollow';
import { useSongGuitar } from './useSongGuitar';
import { songSound } from '../app/songSound';
import { editPath } from './search';
import type { ChartView } from '../riffs/Chart';
import { useOnline } from '../ui/media';
import { allDrawn } from '../riffs/chartTab';
import { useMyRiffs } from '../riffs/mine';
import { TAB_VIEW, tabFor } from '../riffs/songTab';

/* What the phone and desktop song screens share: the clock state, the scrubber and the song keys. */

/** Everything both layouts read off the clock. */
export function useSongState(song: Song) {
  const [t] = useState(() => timeline(song));
  const [mode, setMode] = useState<Mode>('chart');
  const [pace, setPace] = useState<PaceValue>('1');
  const [loop, setLoop] = useState(false);
  // The tab editor hands back with `&tab` so a saved tab shows.
  const [asked, setView] = useState<ChartView>(() => (new URLSearchParams(location.search).has(TAB_VIEW) ? 'tab' : 'chords'));
  const { riffs } = useMyRiffs();
  const hasTab = useMemo(() => allDrawn(t) || !!tabFor(riffs, song.id), [t, riffs, song.id]);
  const view = hasTab ? asked : 'chords';
  const { video, status } = useVideo();
  const online = useOnline();
  // The chart follows the recording only in Play along, once the player answers, with every section tapped.
  const following = mode === 'along' && online && status.phase === 'ready' && follows(song);
  const follow = useMemo<Follow | null>(
    () =>
      following && follows(song)
        ? { pos: () => chartAt(t, song, video.time()), play: () => video.play(), pause: () => video.pause(), seek: (pos) => video.seek(videoAt(t, song, pos)) }
        : null,
    [following, song, t, video],
  );
  useEffect(() => video.setRate(Number(pace)), [video, pace]);
  // Untimed, the chart keeps its own time but starts, waits and stops with the recording; without one that plays, it runs alone.
  const untimed = mode === 'along' && online && !!song.youtubeId && !follows(song);
  const beside = untimed && status.phase !== 'failed';
  // With no video up, the app's guitar plays the chart. Beside a video it would be a second, untimed one.
  const soundOn = songSound.use();
  const plays = mode === 'chart' && soundOn;
  const guitar = useSongGuitar(song, t, plays, Number(pace), loop);
  const own = useChartClock(t, Number(pace), loop, plays ? guitar.follow : follow, plays ? guitar.playing : status.playing, beside ? besideOf(status) : null);
  const clock = useBeside(t, own, video, untimed, loop);
  /** Keeps a song that is playing going, from the same place, when the guitar takes the chart over or gives it up. */
  const handOver = (to: Mode, sounds: boolean) => {
    const guitarNext = to === 'chart' && sounds;
    if (guitarNext === plays) return;
    const going = clock.playing || guitar.starting;
    // A lesson, or a recording the chart is timed to, has its own Play.
    const alone = to === 'chart' || (to === 'along' && !follows(song));
    clock.run(going && !guitarNext && alone);
    if (going && guitarNext) guitar.follow.play(clock.now());
  };
  const changeMode = (to: Mode) => {
    handOver(to, soundOn);
    setMode(to);
  };
  const toggleSound = () => {
    handOver(mode, !soundOn);
    songSound.set(!soundOn).catch((err: unknown) => console.error('Could not keep the song sound setting', err));
  };
  const bar = barAt(t, clock.pos);
  const cur = t.bars[bar];
  // Which of the bar's chords is sounding: a bar can change partway. The sliver keeps a beat's own instant on that beat.
  const part = cur ? partAt(cur, inBar(t, clock.pos) * song.beatsPerBar + 1e-6) : 0;
  const now = cur ? (chordsOf(cur)[part]?.chord ?? cur.chord) : '';
  const strum = strumFor(song, cur?.strum);
  const slot = Math.min(strum.strokes.length - 1, Math.floor(inBar(t, clock.pos) * strum.strokes.length));
  const section = cur?.section ?? 0;
  const label = song.sections[section]?.label ?? '';
  const sound = { on: soundOn, toggle: toggleSound, starting: plays && guitar.starting, problem: plays ? guitar.problem : undefined };
  return { t, hasTab, view, setView, mode, setMode: changeMode, pace, setPace, loop, setLoop, clock, sound, video, status, online, waits: !!follow || beside, bar, part, now, next: nextChord(t.bars, bar, part), strum, slot, section, label };
}
export type SongState = ReturnType<typeof useSongState>;

/**
 * The song position. A drag or click lands on the downbeat under it; the arrows step a bar, Home and End
 * jump to the ends. Section starts are ticks; a looped section is a tinted band.
 */
export function Scrub({ s, big }: { s: SongState; big?: boolean }) {
  const { t, clock, loop, section, label } = s;
  const track = useRef<HTMLDivElement>(null);
  const pct = (x: number) => `${(x / t.total) * 100}%`;
  const seekAt = (e: PointerEvent<HTMLDivElement>) => {
    const box = track.current?.getBoundingClientRect();
    if (!box?.width) return;
    clock.seek(((e.clientX - box.left) / box.width) * t.total);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const to = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? clock.pos - t.barSeconds : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? clock.pos + t.barSeconds : e.key === 'Home' ? 0 : e.key === 'End' ? t.total - t.barSeconds : null;
    if (to === null) return;
    e.preventDefault();
    clock.seek(to);
  };
  const span = sectionSpan(t, section);
  return (
    <div className={`num flex min-w-0 flex-1 items-center gap-3 ${big ? 'text-subhead' : 'text-footnote'} text-label2`}>
      <span className="font-semibold text-label">{fmt(clock.pos)}</span>
      <div
        ref={track}
        role="slider"
        tabIndex={0}
        aria-label="Song position"
        aria-valuemin={0}
        aria-valuemax={Math.round(t.total)}
        aria-valuenow={Math.round(clock.pos)}
        aria-valuetext={`${fmt(clock.pos)} of ${fmt(t.total)}, ${label}`}
        onKeyDown={onKeyDown}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          seekAt(e);
        }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && seekAt(e)}
        className="relative h-11 flex-1 cursor-pointer touch-none rounded-full focus-visible:outline-hidden! focus-visible:ring-2 focus-visible:ring-tint"
      >
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-cell2" />
        {loop && <div aria-hidden className="absolute top-1/2 h-4 -translate-y-1/2 rounded-md bg-tint/20 shadow-[inset_0_0_0_1.5px_var(--tint)]" style={{ left: pct(span.from), width: pct(span.to - span.from) }} />}
        <div className="absolute top-1/2 left-0 h-1.5 -translate-y-1/2 rounded-full bg-tint" style={{ width: pct(clock.pos) }} />
        {t.starts.slice(1).map((b) => (
          <span key={b} aria-hidden className="absolute top-1/2 h-3 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-label3/70" style={{ left: pct(timeOfBar(t, b)) }} />
        ))}
        <div className="absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-3 border-tint bg-cell shadow" style={{ left: pct(clock.pos) }} />
      </div>
      <span>{fmt(t.total)}</span>
    </div>
  );
}

export function useSongKeys(s: SongState, songId: string, onTheater?: () => void) {
  useShortcuts({
    Space: s.clock.toggle,
    ArrowLeft: s.clock.prev,
    ArrowRight: s.clock.next,
    l: () => s.setLoop(!s.loop),
    m: s.mode === 'chart' ? s.sound.toggle : undefined,
    f: onTheater,
    e: () => navigate(editPath(songId)),
    t: s.hasTab ? () => s.setView(s.view === 'tab' ? 'chords' : 'tab') : undefined,
    Escape: () => navigate(ROUTES.songs.path),
  });
}

export const range = (l: ChartLine) => `${l.bars[0]?.inSection ?? 1}–${l.bars[l.bars.length - 1]?.inSection ?? 1}`;
