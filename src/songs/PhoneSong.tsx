import { useState } from 'react';
import { CaretLeft, PencilSimple } from '../ui/icons';
import { Seg } from '../ui/Seg';
import { useNarrowPhone, useShortPhone } from '../ui/media';
import { useSidewaysPhone } from '../ui/orientation';
import { SAFE_X } from '../ui/safeArea';
import { Link, ROUTES } from '../app/router';
import type { Song } from '../plan/songs';
import { LoopSwitch, MediaSlot, MODES, NotTimed, NowNext, PACE_OPTIONS, songMeta, Strum } from './parts';
import { widestOf } from './BarChords';
import { PhoneLine } from './PhoneLine';
import { follows } from './anchors';
import { Scrub, type SongState } from './songState';
import { editPath } from './search';
import { chartLines, lineOf } from './timeline';
import { flagOn } from '../app/flags';
import { TabChart, ViewSwitch } from '../riffs/Chart';
import { useRotatePause } from '../riffs/rotate';
import { SidewaysTab } from './SidewaysTab';
import { GuitarButton, GuitarProblem, PlayGlyph, playLabel } from './SongSound';
import { useOverflows } from '../ui/overflows';
import { LessonNote } from './check/ToCheck';
import { OriginalNote } from './Unread';
import { useVideoColumns } from './videoColumns';

/* The phone song screen, with the loop switch in the transport. */

const scroller = 'fade-more -m-1 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain rounded-card p-1';
// The scroller's mask would clip its own focus ring, so the ring draws on this wrapper (styles.css).
const scrollerBox = 'has-scroller flex min-h-0 flex-col rounded-card';

export function PhoneSong({ song, s }: { song: Song; s: SongState }) {
  const short = useShortPhone();
  const narrow = useNarrowPhone();
  const sideways = useSidewaysPhone();
  useRotatePause(s);
  const [leftRef, leftScrolls] = useOverflows();
  const [rightRef, rightScrolls] = useOverflows();
  const [bodyRef, cols] = useVideoColumns(sideways && s.mode !== 'chart');
  const [lines] = useState(() => chartLines(s.t, 4));
  const at = lineOf(lines, s.bar);
  const widest = widestOf(song.chords);
  const shown = lines.slice(at, at + 4);
  const video = s.mode !== 'chart';
  const play = (
    <button type="button" aria-label={playLabel(s)} onClick={s.clock.toggle} className={`press grid ${sideways ? 'size-14' : 'size-16'} shrink-0 place-items-center rounded-full bg-tint text-on-tint shadow-lg shadow-tint/30`}>
      <PlayGlyph s={s} size={sideways ? 26 : 30} />
    </button>
  );
  const pace = <Seg label="Pace" fit options={PACE_OPTIONS} value={s.pace} onChange={s.setPace} className="min-w-0 flex-1" />;
  const mode = <Seg label="Mode" options={MODES} value={s.mode} onChange={s.setMode} />;
  const loop = <LoopSwitch compact on={s.loop} onChange={s.setLoop} section={s.label} />;
  if (sideways && s.view === 'tab') return <SidewaysTab song={song} s={s} play={play} loop={loop} />;
  const media = <MediaSlot id={s.mode === 'lesson' ? song.lessonYoutubeId : song.youtubeId} empty={s.mode === 'along' ? 'No recording linked' : 'No lesson linked'} s={s} />;
  // The chart can't follow the recording: a dashed chip says so where now and next would be.
  const untimed = video && !follows(song);
  const cue = untimed ? <NotTimed songId={song.id} /> : !(video && short) && s.view === 'chords' ? <NowNext now={s.now} next={s.next} /> : null;
  const strum = s.view === 'chords' && s.strum.strokes.length > 0 && <Strum bar={s.strum} now={s.slot} frozen={!s.clock.playing} />;
  const views = flagOn('tabs') && <ViewSwitch s={s} />;
  // Four lines at PhoneLine's 3rem floor: sideways the chart keeps that height and its column scrolls instead.
  const chart = (
    <div className={`flex flex-1 flex-col overflow-hidden mask-b-from-70% ${sideways ? 'min-h-48' : 'mx-4 mt-2 min-h-0'}`}>
      {shown.map((l, i) => (
        <PhoneLine key={i + at} l={l} d={i} bar={s.bar} part={s.part} widest={widest} label={i === 0 || l.first ? song.sections[l.section]?.label : undefined} />
      ))}
    </div>
  );
  return (
    <div className="flex h-full flex-col overflow-hidden bg-canvas pt-[env(safe-area-inset-top)] text-label">
      {/* Sideways the header shares the body's two columns, so Mode lines up with the right column. */}
      <header className={`shrink-0 items-center pt-2 ${sideways ? `grid grid-cols-2 gap-4 ${SAFE_X}` : 'flex gap-1 px-2'}`} style={cols}>
        <div className={sideways ? 'flex min-w-0 items-center gap-1' : 'contents'}>
          <Link to={ROUTES.songs.path} aria-label="Back to songs" className="grid size-11 shrink-0 place-items-center text-tint-text">
            <CaretLeft size={24} weight="bold" aria-hidden />
          </Link>
          <div className="min-w-0 flex-1 leading-tight">
            {/* Sideways the title has half the width or less: two smaller lines keep a long one's last word. */}
            <h1 className={`font-bold ${sideways ? 'line-clamp-2 text-headline' : 'truncate text-title3'}`}>{song.title}</h1>
            <div className="num truncate text-footnote text-label2">{songMeta(song)}</div>
            <OriginalNote id={song.id} />
            <LessonNote id={song.id} />
          </div>
          <Link to={editPath(song.id)} aria-label="Edit song" className="press grid size-11 shrink-0 place-items-center text-tint-text">
            <PencilSimple size={22} aria-hidden />
          </Link>
        </div>
        {sideways && mode}
      </header>
      {sideways ? (
        // A landscape phone is too short to stack it all: Mode joins the header, the cue takes the left half (a video
        // just its own width) at full height, and the right side scrolls, so the transport stays whole and clear of the notch.
        <div ref={bodyRef} className={`grid min-h-0 flex-1 grid-cols-2 gap-4 py-2 ${SAFE_X}`} style={cols}>
          {/* The scrollers' 4px inner pad keeps edge rings and the current line's glow from being clipped. */}
          <div className={scrollerBox}>
            <div ref={leftRef} {...(!video && { role: 'region', 'aria-label': 'Now and strum', ...(leftScrolls && { tabIndex: 0 }) })} className={`${scroller} justify-center-safe`}>
              {video ? <div className="flex aspect-video h-full max-w-full items-start self-start">{media}</div> : <>{cue}{strum}</>}
            </div>
          </div>
          <div className={scrollerBox}>
            <div ref={rightRef} {...(rightScrolls && { tabIndex: 0 })} role="region" aria-label="Song" className={scroller}>
              {views}
              {video && <>{cue}{strum}</>}
              {chart}
            </div>
          </div>
        </div>
      ) : (
        <>
          {views && <div className="mx-4 mt-2 shrink-0">{views}</div>}
          <div className="mx-4 mt-2 shrink-0">{mode}</div>
          {video && <div className="mx-4 mt-3 shrink-0">{media}</div>}
          {cue && <div className={`mx-4 shrink-0 ${untimed ? 'mt-1' : 'mt-3'}`}>{cue}</div>}
          {strum && <div className="mx-4 mt-2 shrink-0">{strum}</div>}
          {s.view === 'tab' ? (
            <div className="mx-4 mt-4 flex min-h-0 flex-1 flex-col">
              <TabChart song={song} s={s} />
            </div>
          ) : (
            chart
          )}
        </>
      )}
      {/* Above the tab: a line squeezed under the video must never paint over or take the transport's touches. */}
      <div className={`relative z-10 shrink-0 border-t border-sep bg-cell/60 pt-1.5 pb-[max(env(safe-area-inset-bottom),--spacing(6))] ${sideways ? SAFE_X : 'px-4'}`}>
        <GuitarProblem s={s} />
        <div className="flex items-center gap-3">
          {!video && <GuitarButton s={s} />}
          <Scrub s={s} />
        </div>
        {narrow ? (
          <>
            <div className="mt-1.5 flex">{pace}</div>
            <div className="mt-2 flex items-center justify-between gap-3">
              {loop}
              {play}
            </div>
          </>
        ) : (
          <div className="mt-1.5 flex items-center gap-3">
            {pace}
            {loop}
            {play}
          </div>
        )}
      </div>
    </div>
  );
}
