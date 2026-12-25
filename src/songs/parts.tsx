import type { ReactNode } from 'react';
import { CircleNotch, Clock, Repeat, WarningCircle, WifiSlash, YoutubeLogo } from '../ui/icons';
import { Chord } from '../ui/Chord';
import { InfoTip } from '../ui/InfoTip';
import type { Song } from '../plan/songs';
import { VideoHost, type VideoFailure } from './player';
import type { SongState } from './songState';
import { ChordName, nameSize } from './BarChords';
import { timingPath } from './search';
import { Link } from '../app/router';

/** What the video slot reads off a screen: the song screen's state, or the timing editor's. */
type SlotState = Pick<SongState, 'video' | 'status' | 'online' | 'waits'>;
import { inEighths, sayStrum, type StrumBar } from './strum';

/* Pieces both chart layouts share. */

export type Mode = 'along' | 'chart' | 'lesson';
export const MODES = [
  { value: 'along', label: 'Play along' },
  { value: 'chart', label: 'Chart only' },
  { value: 'lesson', label: 'Lesson' },
] as const satisfies readonly { value: Mode; label: string }[];

export const PACE_OPTIONS = [
  { value: '0.75', label: '75%' },
  { value: '0.9', label: '90%' },
  { value: '1', label: '100%' },
] as const;
export type PaceValue = (typeof PACE_OPTIONS)[number]['value'];

export const sig = (s: Song) => `${s.beatsPerBar}/${inEighths(s.beatsPerBar) ? 8 : 4}`;

/** "Ben E. King · Capo 2 · 119 bpm", with the time signature on desktop. */
export function songMeta(s: Song, withSig = false) {
  return [s.artist, s.capo ? `Capo ${s.capo}` : null, `${Math.round(s.bpm)} bpm`, withSig ? sig(s) : null].filter(Boolean).join(' · ');
}

export const ARROW = { D: '↓', U: '↑', X: '×', '-': '' } as const;
const SAY_STROKE = { D: 'down', U: 'up', X: 'slap', '-': 'rest' } as const;

/**
 * The strum strip: a count over each slot and the stroke under it. Ghost slots (the arm passes, no
 * stroke) are greyed and never light up, so the highlight only ever lands on something to play. A strum nobody
 * knows yet draws nothing.
 */
export function Strum({ bar, now, big, frozen, onTap }: { bar: StrumBar; now: number; big?: boolean; frozen?: boolean; /** The editor's strip: each count is a button that cycles its stroke. */ onTap?: (slot: number) => void }) {
  if (!bar.strokes.length) return null;
  const dense = bar.strokes.length > 8;
  const size = dense ? (big ? 'h-12 text-callout' : 'h-11 text-footnote') : big ? 'h-14 text-title3' : 'h-12 text-callout';
  const Cell = onTap ? 'button' : 'div';
  return (
    <div className={`grid ${dense ? 'gap-0.5' : 'gap-1'}`} style={{ gridTemplateColumns: `repeat(${bar.strokes.length}, minmax(0,1fr))` }} role={onTap ? 'group' : 'img'} aria-label={`Strum: ${sayStrum(bar)}`}>
      {bar.strokes.map((p, i) => {
        const ghost = p === '-';
        const isNow = !frozen && !ghost && i === now;
        const played = !frozen && !ghost && i < now;
        return (
          <Cell
            key={i}
            {...(onTap ? { type: 'button' as const, onClick: () => onTap(i), 'aria-label': `Count ${bar.counts?.[i] ?? i + 1}: ${SAY_STROKE[p]}` } : { 'aria-hidden': true })}
            className={`num flex min-w-0 flex-col items-center justify-center rounded-xl leading-none font-bold ${size} ${onTap ? 'press' : ''} ${ghost ? 'text-label3 ring-1 ring-sep' : isNow ? 'bg-tint text-on-tint shadow-md shadow-tint/25' : played ? 'bg-cell2 text-label2' : 'bg-cell text-label ring-1 ring-sep'}`}
          >
            <span>{bar.counts?.[i] ?? ''}</span>
            <span className={`mt-0.5 font-semibold ${big && !dense ? 'text-callout' : 'text-footnote'}`}>{ARROW[p] || '·'}</span>
          </Cell>
        );
      })}
    </div>
  );
}

/** Now + next on a phone: the only place the fingering shows. Size, not words, says which is which. */
export function NowNext({ now, next }: { now: string; next: string }) {
  return (
    <div className="grid grid-cols-[3fr_2fr] items-center rounded-card bg-cell py-1.5" role="group" aria-label={`Now ${now}, next ${next}`}>
      <div className="@container flex items-center justify-center gap-3 px-2">
        <span className="leading-none font-bold text-tint-text" style={{ fontSize: nameSize(now, 'var(--text-display-m)', 96) }} aria-hidden>
          <ChordName c={now} scale={0.7} />
        </span>
        <Chord name={now} width={84} />
      </div>
      <div className="@container flex items-center justify-center gap-2 border-l border-sep px-2">
        <span className="leading-none font-bold text-label2" style={{ fontSize: nameSize(next, 'var(--text-title1)', 68) }} aria-hidden>
          <ChordName c={next} scale={0.7} />
        </span>
        <Chord name={next} width={60} fingers={false} />
      </div>
    </div>
  );
}

/** The dashed chip that says the chart keeps its own time rather than the recording's, with the fix beside it. */
export function NotTimed({ songId, desk }: { songId: string; desk?: boolean }) {
  return (
    <div className="flex h-11 shrink-0 items-center gap-2">
      <span className="flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-footnote font-semibold text-label2 outline-dashed outline-[1.5px] -outline-offset-[1.5px] outline-label3-graphic">
        <Clock size={15} weight="bold" aria-hidden />
        Not timed
      </span>
      <Link to={timingPath(songId)} className={`grid h-11 shrink-0 place-items-center rounded-full text-subhead font-semibold text-tint-text ${desk ? 'hover-fill px-3' : 'px-2'}`}>
        Time it
      </Link>
    </div>
  );
}

const FAILED: Record<VideoFailure, { title: string; tip: string }> = {
  blocked: { title: 'This upload won’t play here', tip: 'The owner blocks playback outside YouTube. Another upload of the same song usually works.' },
  gone: { title: 'This video is gone', tip: 'YouTube says it was removed or made private. Another upload of the same song usually works.' },
  load: { title: 'YouTube didn’t load', tip: 'The player didn’t answer. The chart and click still work.' },
};

/**
 * The video slot for Play along and Lesson. Every state sits in the same 16:9 box, so switching mode
 * never reflows the chart: the player under its loading and buffering covers, a failure, no
 * connection, or nothing linked. It never shows a still pretending to play.
 */
export function MediaSlot({ id, empty, s, rounded = 'rounded-card' }: { id: string | undefined; empty: string; s: SlotState; rounded?: string }) {
  const frame = `relative flex aspect-video w-full shrink-0 flex-col items-center justify-center overflow-hidden px-5 text-center ${rounded}`;
  const card = 'bg-cell shadow-[inset_0_0_0_1.5px_var(--sep)]';
  if (!s.online || !id) {
    return (
      <div className={`${frame} ${card}`} role={s.online ? undefined : 'alert'}>
        {s.online ? (
          <YoutubeLogo size={34} weight="fill" className="text-label3" aria-hidden />
        ) : (
          <span className="grid size-12 place-items-center rounded-full bg-cell2 text-label2">
            <WifiSlash size={26} weight="bold" aria-hidden />
          </span>
        )}
        <div className="mt-2 flex items-center gap-1 text-body font-semibold">
          {!s.online ? 'Needs internet' : empty}
          {!s.online && <InfoTip text="The recording streams from YouTube. The chart and click work offline." />}
        </div>
      </div>
    );
  }
  const { phase, failure, buffering } = s.status;
  const failed = phase === 'failed' && failure ? FAILED[failure] : null;
  return (
    <div className={`${frame} bg-black`}>
      <VideoHost video={s.video} videoId={id} className={failed ? 'invisible' : ''} />
      {phase === 'loading' && (
        <div className="absolute inset-0 grid place-items-center bg-cell2" role="status">
          <CircleNotch size={30} weight="bold" className="animate-spin text-label2 motion-reduce:animate-none" aria-hidden />
          <span className="sr-only">Loading video</span>
        </div>
      )}
      {buffering && s.waits && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/35" role="status">
          <CircleNotch size={34} weight="bold" className="animate-spin text-white motion-reduce:animate-none" aria-hidden />
          <span className="sr-only">Buffering. The chart waits.</span>
        </div>
      )}
      {failed && (
        <div className={`absolute inset-0 flex flex-col items-center justify-center px-5 ${rounded} ${card}`} role="alert">
          <span className="grid size-12 place-items-center rounded-full bg-bad/12 text-bad">
            <WarningCircle size={26} weight="bold" aria-hidden />
          </span>
          <div className="mt-2 flex items-center gap-1 text-body font-semibold">
            {failed.title}
            <InfoTip text={failed.tip} />
          </div>
        </div>
      )}
    </div>
  );
}

/** Loop this section. `compact` drops the icon, never the word, and stacks it so "100%" fits in the pace beside it. */
export function LoopSwitch({ on, onChange, section, compact }: { on: boolean; onChange: (v: boolean) => void; section: string; compact?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`Loop ${section}`}
      onClick={() => onChange(!on)}
      className={`press flex shrink-0 items-center font-semibold ${compact ? 'h-14 flex-col justify-center gap-1 rounded-card px-3 text-footnote leading-none' : 'h-12 gap-2 rounded-full pr-2.5 pl-4 text-callout'} ${on ? 'bg-tint/15 text-tint-text shadow-[inset_0_0_0_2px_var(--tint)]' : 'bg-cell text-label shadow-[inset_0_0_0_1px_var(--sep)] hover-lift'}`}
    >
      {!compact && <Repeat size={19} weight="bold" aria-hidden />}
      Loop
      <span aria-hidden className={`flex h-6 w-10 shrink-0 rounded-full p-0.5 ${on ? 'justify-end bg-tint' : 'bg-label3/70'}`}>
        <span className="block size-5 rounded-full bg-knob shadow-sm" />
      </span>
    </button>
  );
}

/** The first four chords, or as many as fit a row when their names are long. */
const chipsOf = (chords: readonly string[]) => chords.slice(0, 4).filter((_, i, four) => i < 2 || four.slice(0, i + 1).join('').length <= 9);

/** Chord chips for a list row. */
export const ChordChips = ({ chords, size = 'sm' }: { chords: readonly string[]; size?: 'sm' | 'md' }) => (
  <span className="flex shrink-0 gap-1" role="img" aria-label={`Chords ${chords.join(', ')}`}>
    {chipsOf(chords).map((c, i) => (
      // Under 360px the phone row keeps two chips, so a title like "Knockin' on Heaven's Door" reads whole in two lines.
      <span key={c} aria-hidden className={`inline-grid shrink-0 ${i >= 2 && size === 'sm' ? 'max-narrow:hidden' : ''} place-items-center rounded-lg bg-cell2 font-bold text-label ${size === 'md' ? 'h-8 min-w-8 px-2 text-callout' : 'h-7 min-w-7 px-1.5 text-footnote'}`}>
        {c}
      </span>
    ))}
  </span>
);

/** Progress through a run of steps: done ones green, the current one a longer tint bar. */
export function Pips({ of, done, now }: { of: number; done: (i: number) => boolean; now: number | null }) {
  return (
    <span className="inline-flex items-center gap-1.5" aria-hidden>
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className={`h-2 rounded-full ${done(i) ? 'w-2 bg-ok' : i === now ? 'w-4.5 bg-tint' : 'w-2 bg-cell2 shadow-[inset_0_0_0_1px_var(--sep)]'}`} />
      ))}
    </span>
  );
}

const FIGURE = 'var(--label3-graphic)';

/**
 * A drawn frame of a camera view (0 front, 1 fretting hand, 2 picking hand): what each technique
 * view should show, before anything is filmed.
 */
export function Still({ angle, className = '', children }: { angle: 0 | 1 | 2; className?: string; children?: ReactNode }) {
  return (
    <div className={`relative overflow-hidden bg-[color-mix(in_oklab,var(--cell2)_40%,black)] ${className}`}>
      <svg viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
        <rect width="160" height="90" fill="color-mix(in oklab, var(--cell2) 55%, black)" />
        <rect y="62" width="160" height="28" fill="color-mix(in oklab, var(--cell2) 35%, black)" />
        <g fill="none" stroke={FIGURE} strokeWidth="2" strokeLinecap="round">
          {angle === 0 && (
            <>
              <circle cx="80" cy="24" r="9" />
              <path d="M62 70c0-18 8-30 18-30s18 12 18 30" />
              <path d="M58 58 118 40" strokeWidth="4" />
              <ellipse cx="66" cy="60" rx="12" ry="9" fill="color-mix(in oklab, var(--tint) 55%, black)" stroke="none" />
            </>
          )}
          {angle === 1 && (
            <>
              <path d="M10 70 150 30" strokeWidth="10" stroke="color-mix(in oklab, var(--tint) 45%, black)" />
              {[30, 52, 74, 96, 118].map((x) => (
                <path key={x} d={`M${x} ${66 - (x - 10) * 0.29} l6 -10`} />
              ))}
              <path d="M70 40c4-8 10-10 14-6m-6 8c4-8 10-10 14-6m-6 8c4-8 10-10 14-6" strokeWidth="3" />
            </>
          )}
          {angle === 2 && (
            <>
              <ellipse cx="72" cy="56" rx="34" ry="24" fill="color-mix(in oklab, var(--tint) 45%, black)" stroke="none" />
              <circle cx="78" cy="54" r="8" />
              <path d="M96 20c10 14 12 26 4 40" strokeWidth="5" />
              <path d="M100 60l8 4" strokeWidth="3" />
            </>
          )}
        </g>
      </svg>
      {children}
    </div>
  );
}
