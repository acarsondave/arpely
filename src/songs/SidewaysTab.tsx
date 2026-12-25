import type { ReactNode } from 'react';
import { CaretLeft } from '../ui/icons';
import { Seg } from '../ui/Seg';
import { Link, ROUTES } from '../app/router';
import type { Song } from '../plan/songs';
import { MediaSlot, PACE_OPTIONS } from './parts';
import { Scrub, type SongState } from './songState';
import { TabChart, TabSource, ViewSwitch } from '../riffs/Chart';
import { GuitarButton, GuitarProblem } from './SongSound';
import { LessonNote } from './check/ToCheck';
import { OriginalNote } from './Unread';

/**
 * The tab on a phone on its side: a slim top bar, the tab line filling the middle, and the
 * transport along the bottom where both thumbs reach, play on the right. Side insets clear the notch.
 */
export function SidewaysTab({ song, s, play, loop }: { song: Song; s: SongState; play: ReactNode; loop: ReactNode }) {
  const video = s.mode !== 'chart';
  return (
    <div className="flex h-full flex-col overflow-hidden bg-canvas pr-[max(env(safe-area-inset-right),--spacing(3))] pl-[max(env(safe-area-inset-left),--spacing(1))] text-label">
      <header className="flex shrink-0 items-center gap-2 pt-1">
        <Link to={ROUTES.songs.path} aria-label="Back to songs" className="grid size-11 shrink-0 place-items-center text-tint-text">
          <CaretLeft size={24} weight="bold" aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-headline font-bold">
            {song.title} <span className="font-normal text-label2">· {s.label}</span>
          </h1>
          <OriginalNote id={song.id} />
          <LessonNote id={song.id} />
        </div>
        <TabSource song={song} s={s} />
        <div className="w-44 shrink-0">
          <ViewSwitch s={s} />
        </div>
      </header>
      <div className="flex min-h-0 flex-1 items-center gap-3">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col self-stretch">
          <TabChart song={song} s={s} center />
        </div>
        {video && (
          // Play along keeps its recording: the chart follows it, so the player has to stay mounted.
          <div className="w-52 shrink-0">
            <MediaSlot id={s.mode === 'lesson' ? song.lessonYoutubeId : song.youtubeId} empty={s.mode === 'along' ? 'No recording linked' : 'No lesson linked'} s={s} />
          </div>
        )}
      </div>
      <div className="relative z-10 flex shrink-0 items-center gap-3 pb-[max(env(safe-area-inset-bottom),--spacing(2))] pl-2">
        <GuitarProblem s={s} />
        {!video && <GuitarButton s={s} />}
        <Scrub s={s} />
        <Seg label="Pace" options={PACE_OPTIONS} value={s.pace} onChange={s.setPace} className="w-48 shrink-0" />
        {loop}
        {play}
      </div>
    </div>
  );
}
