import { useState, type ReactNode } from 'react';
import { CaretLeft, FrameCorners, PencilSimple, Repeat, SkipBack, SkipForward } from '../ui/icons';
import { KeyHint } from '../ui/Kbd';
import { Seg } from '../ui/Seg';
import { useDeskStep, useFullNav } from '../ui/media';
import { Link, ROUTES } from '../app/router';
import type { Song } from '../plan/songs';
import { LoopSwitch, MediaSlot, MODES, NotTimed, PACE_OPTIONS, songMeta, Strum } from './parts';
import { follows } from './anchors';
import { DeskNowNext, Shapes } from './DeskChords';
import { Scrub, useSongKeys, type SongState } from './songState';
import { CELL_MAX, ChartGrid, LABEL_W } from './ChartGrid';
import { editPath } from './search';
import { fmt, sectionSpan } from './timeline';
import { flagOn } from '../app/flags';
import { TabChart, ViewSwitch } from '../riffs/Chart';
import { GuitarButton, GuitarProblem, PlayGlyph, playLabel } from './SongSound';
import { LessonNote } from './check/ToCheck';
import { OriginalNote } from './Unread';

/* The desktop song screen: outline, chart grid, now and next, transport. */

/** Top bar of the full-window chart: back with its Esc hint, title and meta, the mode switch on the right. */
function DeskTop({ song, children, actions }: { song: Song; children?: ReactNode; actions: ReactNode }) {
  return (
    <header className="flex h-18 shrink-0 items-center gap-4 border-b border-sep pr-6 pl-3">
      <KeyHint label="Back to songs" keys={['Esc']} side="bottom">
        <Link to={ROUTES.songs.path} aria-label="Back to songs" className="hover-fill grid size-11 place-items-center rounded-full text-tint-text">
          <CaretLeft size={22} weight="bold" aria-hidden />
        </Link>
      </KeyHint>
      <div className="min-w-0 leading-tight">
        {/* Beside the title: the bar has no height for a third line. */}
        <div className="flex items-baseline gap-3">
          <h1 className="truncate text-title2 font-bold tracking-tight">{song.title}</h1>
          <div className="flex shrink-0 items-baseline gap-3"><LessonNote id={song.id} /></div>
        </div>
        <div className="num truncate text-subhead text-label2">{songMeta(song, true)}</div>
        <OriginalNote id={song.id} />
      </div>
      <div className="flex min-w-0 flex-1 justify-center">{children}</div>
      <div className="flex shrink-0 items-center gap-3">{actions}</div>
    </header>
  );
}

/** The sections, each a jump to its start; the one you are on is marked, and looped when the loop is on. */
function Outline({ song, s }: { song: Song; s: SongState }) {
  return (
    <nav aria-label="Sections" className="thin-scroll flex min-h-0 flex-col overflow-y-auto">
      <ol className="flex flex-col gap-0.5">
        {song.sections.map((x, i) => {
          const now = i === s.section;
          const from = sectionSpan(s.t, i).from;
          return (
            <li key={i}>
              <button
                type="button"
                aria-current={now ? 'true' : undefined}
                onClick={() => s.clock.seek(from)}
                className={`relative flex h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-subhead ${now ? 'is-selected font-semibold' : 'hover-fill'} ${i < s.section ? 'text-label2' : ''}`}
              >
                {now && <span aria-hidden className="absolute inset-y-2 left-0 w-0.75 rounded-full bg-tint" />}
                {now && s.loop && <Repeat size={15} weight="bold" className="text-tint-text" aria-label="Looping" />}
                <span className="flex-1 truncate">{x.label}</span>
                <span className="num text-footnote text-label2">{fmt(from)}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function Transport({ s }: { s: SongState }) {
  const wide = useDeskStep() >= 2;
  const { clock } = s;
  return (
    <footer className="relative z-10 flex h-22 shrink-0 items-center gap-[clamp(--spacing(3),1.4vw,--spacing(6))] border-t border-sep bg-cell/70 px-6">
      <GuitarProblem s={s} />
      <div className="flex shrink-0 items-center gap-2">
        <KeyHint label="Previous section" keys={['←']}>
          <button type="button" aria-label="Previous section" onClick={clock.prev} className="hover-fill grid size-12 place-items-center rounded-full text-label">
            <SkipBack size={24} weight="fill" aria-hidden />
          </button>
        </KeyHint>
        <KeyHint label={playLabel(s)} keys={['Space']}>
          <button type="button" aria-label={playLabel(s)} onClick={clock.toggle} className={`press hover-bright flex h-14 items-center justify-center gap-2 rounded-full bg-tint text-title3 font-bold text-on-tint ${wide ? 'pr-6 pl-5' : 'w-14'}`}>
            <PlayGlyph s={s} size={26} />
            {wide && (clock.playing ? 'Pause' : 'Play')}
          </button>
        </KeyHint>
        <KeyHint label="Next section" keys={['→']}>
          <button type="button" aria-label="Next section" onClick={clock.next} className="hover-fill grid size-12 place-items-center rounded-full text-label">
            <SkipForward size={24} weight="fill" aria-hidden />
          </button>
        </KeyHint>
      </div>
      <Scrub s={s} big />
      {s.mode === 'chart' && (
        <KeyHint label="Guitar sound" keys={['M']} side="top">
          <GuitarButton s={s} />
        </KeyHint>
      )}
      <KeyHint label="Pace" side="top">
        <Seg className="w-[clamp(--spacing(46.5),14vw,--spacing(58))]" label="Pace" tone="neutral" options={PACE_OPTIONS} value={s.pace} onChange={s.setPace} />
      </KeyHint>
      <KeyHint label="Loop this section" keys={['L']} side="top-end">
        <LoopSwitch on={s.loop} onChange={s.setLoop} section={s.label} />
      </KeyHint>
    </footer>
  );
}

export function DeskSong({ song, s }: { song: Song; s: SongState }) {
  const fullNav = useFullNav();
  const [theaterOn, setTheater] = useState(false);
  const video = s.mode !== 'chart';
  // Theater is a bigger video slot, so it only exists while there is one.
  const theater = theaterOn && video;
  // With a recording up that the chart isn't timed to, the side shows the shapes rather than a now/next that can't match it.
  const following = !video || follows(song);
  useSongKeys(s, song.id, video ? () => setTheater(!theaterOn) : undefined);
  const cols = `${fullNav ? 'clamp(200px, 12.5vw, 240px) ' : ''}${theater ? 'minmax(0,1fr)' : `minmax(0, ${LABEL_W + 8 * CELL_MAX}px) minmax(clamp(300px, 24vw, 440px), 1fr)`}`;
  const slot = (
    <div className="relative">
      <MediaSlot id={s.mode === 'lesson' ? song.lessonYoutubeId : song.youtubeId} empty={s.mode === 'along' ? 'No recording linked' : 'No lesson linked'} s={s} rounded="rounded-panel" />
      <span className="absolute top-1.5 right-1.5">
        <KeyHint label={theater ? 'Exit theater' : 'Theater'} keys={['F']} side="left">
          <button type="button" aria-label={theater ? 'Exit theater' : 'Theater'} aria-pressed={theater} onClick={() => setTheater(!theaterOn)} className="hover-fill grid size-11 place-items-center rounded-full text-label2">
            <FrameCorners size={20} weight="bold" aria-hidden />
          </button>
        </KeyHint>
      </span>
    </div>
  );
  // Theater keeps the 16:9 slot and the strum under it inside the window: its height minus the bars and gaps.
  const theaterWidth = 'calc((100dvh - 4.5rem - 5.5rem - 2.5rem - 7rem) * 16 / 9)';
  return (
    <div className="flex h-full flex-col bg-canvas text-label">
      <DeskTop
        song={song}
        actions={
          <>
            <KeyHint label="Edit song" keys={['E']} side="bottom">
              <Link to={editPath(song.id)} aria-label="Edit song" className="hover-fill grid size-11 place-items-center rounded-full text-label2">
                <PencilSimple size={22} aria-hidden />
              </Link>
            </KeyHint>
            {flagOn('tabs') && <ViewSwitch s={s} desk />}
            <Seg className="w-[clamp(--spacing(75),24vw,--spacing(95))]" label="Mode" tone="neutral" options={MODES} value={s.mode} onChange={s.setMode} />
          </>
        }
      >
        {s.mode === 'along' && !follows(song) && <NotTimed songId={song.id} desk />}
      </DeskTop>
      <div className="grid min-h-0 flex-1 gap-5 px-6 py-5" style={{ gridTemplateColumns: cols }}>
        {fullNav && <Outline song={song} s={s} />}
        {theater ? (
          <div className="flex min-h-0 flex-col items-center justify-center gap-4">
            <div className="w-full" style={{ maxWidth: theaterWidth }}>
              {slot}
            </div>
            <div className="w-full" style={{ maxWidth: theaterWidth }}>
              <Strum bar={s.strum} now={s.slot} big frozen={!s.clock.playing} />
            </div>
          </div>
        ) : (
          <>
            {s.view === 'tab' ? <TabChart song={song} s={s} /> : <ChartGrid song={song} s={s} />}
            <div className="flex min-h-0 flex-col gap-4">
              {video && slot}
              {following ? <DeskNowNext now={s.now} next={s.next} /> : <Shapes chords={song.chords} />}
              {/* The tab has its own count and hand; the chart's strum beside a picked tab would say to play something else. */}
              {following && s.view === 'chords' && s.strum.strokes.length > 0 && (
                <section className="rounded-panel bg-cell p-3" aria-label="Strum">
                  <Strum bar={s.strum} now={s.slot} big frozen={!s.clock.playing} />
                </section>
              )}
            </div>
          </>
        )}
      </div>
      <Transport s={s} />
    </div>
  );
}
