import { memo, useLayoutEffect, useMemo, type CSSProperties } from 'react';
import { useReducedMotion } from '../ui/media';
import { DeviceMobile } from '../ui/icons';
import type { Stroke } from './chartTab';
import { Marks } from './marks';
import { countRow, grainOf } from './count';
import { STRINGS, type Live, type Mark, type Note } from './model';
import { stepSlots } from './step';
import { MD_GAP, TabStaff, useWidth } from './tab';

/* The one-line tab: pieces the song roll and the riff line share, and the riff line itself. */

export const LEAD = 0.25; // playhead a quarter in, so most of the line is what's coming
const NOTE_PX = 34; // between the closest notes on a phone: chips at TabStaff 'md' never touch
const PAD = 24; // clear of the edge fade, so bar 1 and the last note read at rest
const NONE: readonly Stroke[] = []; // one array, so the memoised marks don't redraw every frame

/** The six string names, fixed at the line's left while it moves. `top` is the first string's y. */
export function StringNames({ top, gap, height }: { top: number; gap: number; height?: number }) {
  return (
    <div className="relative w-6 shrink-0" style={{ height }} aria-hidden>
      {STRINGS.map((n, i) => (
        <span key={i} className="num absolute left-0 -translate-y-1/2 text-footnote font-semibold text-label2" style={{ top: top + i * gap }}>
          {n}
        </span>
      ))}
    </div>
  );
}

/**
 * Tint line with a diamond cap in the gap above the top string; drawn behind the notes so they stay readable.
 * `lift`: how many string gaps the cap sits above the top string.
 */
export function Playhead({ top, gap, lift = 0.6, style }: { top: number; gap: number; lift?: number; style: CSSProperties }) {
  return (
    <div className="pointer-events-none absolute" style={{ top: top - gap * lift, height: gap * (lift + 5.45), ...style }} aria-hidden>
      <div className="mx-auto h-full w-[3px] rounded-full bg-tint" />
      <div className="absolute -top-1 left-1/2 size-2.5 -translate-x-1/2 rotate-45 rounded-[2px] bg-tint" />
    </div>
  );
}

/**
 * Turns the phone on its side, holds, and back: the rotate prompt. It takes the source line's place for a moment,
 * so it covers no music, and `onDone` says the phone has finished turning.
 */
export function RotateHint({ onDone }: { onDone: () => void }) {
  return (
    <span className="flex items-center gap-2 text-label" aria-hidden>
      <DeviceMobile size={20} className="rl-turn shrink-0 text-tint-text" onAnimationEnd={onDone} />
      Rotate your phone
    </span>
  );
}

// Memoised: playback ticks every frame, but the staff only redraws when the note under the playhead changes.
const Staff = memo(TabStaff);

/**
 * A riff on one line, read left to right: the phone editor's preview and the phone result. Notes keep the
 * roll's spacing however long the riff is, so chips never collide. At rest the line scrolls sideways from bar 1.
 * Playing (`at`, in slots), the playhead walks in to a quarter of the way, holds while the line slides under
 * it, and walks out over the last bars, so both ends stay readable. Reduced motion steps the line, like the song
 * roll. No rotate prompt: the editor's keypad needs the phone upright, and a result is a glance.
 */
export function RiffLine({ notes, marks, slots, bar, beat, at, heat, err, live, label }: { notes: Note[]; marks?: readonly Mark[]; slots: number; bar: number; beat?: number; at?: number; heat?: readonly (number | undefined)[]; err?: { s: number; t: number }; live?: Live; label: string }) {
  const [box, w] = useWidth<HTMLDivElement>();
  const reduced = useReducedMotion();
  const counts = useMemo(() => countRow({ notes, slots, bar, beat }), [notes, slots, bar, beat]);
  const slotPx = NOTE_PX / grainOf({ notes, bar, beat });
  const top = MD_GAP + 6; // TabStaff with bar numbers puts the first string a gap and a bit down
  const playing = at !== undefined;
  // Clamped: editing the paste mid-playback can shorten the riff under a running clock.
  const pos = playing ? Math.min(at, slots - 0.5) : 0;
  const head = PAD + (pos + 0.5) * slotPx;
  const hop = stepSlots(bar, w * (1 - LEAD), slotPx);
  const follow = PAD + ((reduced ? Math.floor(pos / hop) * hop : pos) + 0.5) * slotPx;
  const scroll = playing ? Math.max(0, Math.min(slots * slotPx + PAD * 2 - w, follow - w * LEAD)) : 0;
  // The line follows by scrolling its own box, so the sideways scroll left at rest has nothing to fight;
  // stopping brings it back to bar 1.
  useLayoutEffect(() => {
    const el = box.current;
    if (el) el.scrollTo({ left: scroll });
  }, [box, scroll, playing]); // playing too: a sideways scroll left at rest must not hide bar 1 when Play starts
  return (
    <div className="flex rounded-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-tint">
      <StringNames top={top} gap={MD_GAP} />
      <div
        ref={box}
        role="group"
        tabIndex={playing ? -1 : 0}
        aria-label={playing ? label : `${label}, scroll sideways`}
        className={`rf-fade-x thin-scroll relative min-w-0 flex-1 focus-visible:outline-none! ${playing ? 'overflow-hidden' : 'overflow-x-auto'}`}
      >
        <div className="relative" style={{ width: slots * slotPx + PAD * 2, paddingInline: PAD }}>
          {playing && <Playhead top={top} gap={MD_GAP} style={{ left: 0, transform: `translateX(calc(${head}px - 50%))` }} />}
          <div className="relative">
            <Staff notes={notes} slots={slots} bar={bar} beat={beat} counts={counts} size="md" heat={heat} err={err} live={live} now={playing ? Math.floor(pos) : undefined} playback={playing} bare label={label} />
            {marks && <Marks notes={notes} marks={marks} strokes={NONE} slots={slots} px={slotPx} gap={MD_GAP} top={top} now={playing ? Math.floor(pos) : undefined} behind={Math.floor((w * LEAD) / slotPx)} />}
          </div>
        </div>
      </div>
    </div>
  );
}
