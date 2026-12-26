import './riffs.css';
import { memo, useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { useReducedMotion } from '../ui/media';
import { usePortraitPhone, useSidewaysPhone } from '../ui/orientation';
import type { Song } from '../plan/songs';
import { ARROW } from '../songs/parts';
import type { SongState } from '../songs/songState';
import { sectionSpan, timeOfBar } from '../songs/timeline';
import { cut, type SongTab } from './chartTab';
import { namesOf, slotPx, sounding } from './chordFit';
import { ChordLabel, ChordRow, HEAD, rollFit, roomOf } from './ChordRow';
import { LEAD, Playhead, RotateHint, StringNames } from './line';
import { Marks } from './marks';
import { useLandscapeLock } from './rotate';
import { stepSlots } from './step';
import { BARE_TOP, TabStaff, useWidth } from './tab';
import { LINE_MIN, TabLines } from './TabLines';

// The roll: the whole song's tab on one line, read left to right, sliding under a fixed playhead.
const MIN_GAP = 18; // a phone on its side in a browser tab: about 200 px between the top bar and the transport
const EASY_GAP = 28; // read from a stand: the roll gets this much before the still lines get any room
const MAX_GAP = 40; // past this a laptop shows less of what's coming, not a clearer now
const COUNT = 24; // the spoken count under the staff
const HANDS = 20; // strum arrows under the count
const FOOT = 44;
const SPACE = 12; // between the card and what's under it
const UPRIGHT_LEAD = 0.16; // an upright phone is narrow: the playhead moves over to keep the next downbeat in view (long names a beat or less apart can still push it out)
const DRAG = 8; // px before a press becomes a drag, so a tap with a wobble still counts as a tap
// The staff draws no bar numbers here (the chord row carries them), so the top string sits BAND gaps down.
const BAND = BARE_TOP;
const staffH = (gap: number) => gap * (BAND + 5.7);

// Memoised: the clock ticks every frame but the staff only redraws when the note under the playhead changes.
const Staff = memo(TabStaff);

/** The count under each slot, and the strumming hand under it where the chart gives one. */
const Counts = memo(function Counts({ tab, from, slots, px, now }: { tab: SongTab; from: number; slots: number; px: number; now: number }) {
  return (
    <div className="relative" style={{ height: COUNT + (tab.hands.size ? HANDS : 0) }} aria-hidden>
      {Array.from({ length: slots }, (_, t) => {
        const count = tab.counts[t % tab.bar] ?? '';
        const hand = tab.hands.get(from + t);
        const tone = t === now ? 'text-tint-text' : /\d/.test(count) ? 'text-label' : 'text-label3';
        return (
          <span key={t} className={`num absolute top-0 flex -translate-x-1/2 flex-col items-center text-footnote leading-5 font-semibold ${tone}`} style={{ left: (t + 0.5) * px }}>
            <span className="h-5">{count}</span>
            {hand && <span className={t === now ? '' : 'text-label2'}>{ARROW[hand]}</span>}
          </span>
        );
      })}
    </div>
  );
});

/** `foot`: where the tab came from and the way to change it, between the roll and the lines; it's handed the rotate prompt while that shows. */
export function TabRoll({ song, tab, s, center, foot }: { song: Song; tab: SongTab; s: SongState; center?: boolean; foot?: (hint: ReactNode) => ReactNode }) {
  const { t, clock } = s;
  const reduced = useReducedMotion();
  const portrait = usePortraitPhone();
  const sideways = useSidewaysPhone();
  const [root, , H] = useWidth<HTMLDivElement>();
  const [box, w] = useWidth<HTMLDivElement>();
  const [drag, setDrag] = useState<number | null>(null);
  const grab = useRef<{ x: number; id: number; moved: boolean; dx: number } | null>(null);

  // The strings spread to fill the height there is. Still lines join once the roll is easy to read without that room.
  const lane = (tab.counts.length ? COUNT : 0) + (tab.hands.size ? HANDS : 0);
  const room = H - HEAD - lane - SPACE - (foot ? FOOT : 0);
  const lines = !center && room - staffH(EASY_GAP) >= LINE_MIN;
  const fit = (lines ? Math.min(room - LINE_MIN, room * 0.55) : room) / (BAND + 5.7);
  const gap = H ? Math.max(lines ? EASY_GAP : MIN_GAP, Math.min(MAX_GAP, fit)) : EASY_GAP;
  const { changes, need } = useMemo(() => namesOf(t.bars, tab.bar, song.beatsPerBar), [t, tab.bar, song.beatsPerBar]);
  const lead = portrait ? UPRIGHT_LEAD : LEAD;
  const px = slotPx(Math.max(30, Math.round(gap * 1.1)), (w * (1 - lead)) / tab.bar, need);
  const top = HEAD + gap * BAND; // first string's y
  const height = HEAD + staffH(gap) + lane;

  // The prompt turns the phone a few times, then gets out of the way; playing sends it off at once.
  const [turned, setTurned] = useState(false);
  const hint = portrait && !turned && !clock.playing;
  // Mounted empty, then filled: turning the phone remounts the tab, and a live region born full is often not read.
  const [said, setSaid] = useState('');
  useEffect(() => {
    const id = requestAnimationFrame(() => setSaid(portrait ? 'Rotate your phone' : ''));
    return () => cancelAnimationFrame(id);
  }, [portrait]);

  const slots = t.bars.length * tab.bar;
  const labels = useMemo(() => song.sections.map((x) => x.label), [song]);
  const secPerSlot = t.barSeconds / tab.bar;
  const at = clock.pos / secPerSlot + 1e-6; // a seek to a bar line lands on its first slot, not a hair before it
  // Reduced motion: the line steps along instead of gliding, and the playhead walks across each step.
  const hop = stepSlots(tab.bar, w * (1 - lead), px);
  const shown = reduced ? Math.floor(at / hop) * hop : at;
  const now = Math.min(slots - 1, Math.floor(at));
  const span = sectionSpan(t, s.section);
  // TabStaff centres a note in its slot; the half-slot shift puts that centre on the playhead at its onset.
  const x = w * lead - shown * px + (drag ?? 0) - px / 2;
  // The chord being played stays at the playhead until the next one arrives and pushes it off.
  const step = tab.bar * px;
  const under = shown - (drag ?? 0) / px;
  const pinned = Math.max(0, Math.min(t.bars.length - 1, Math.floor(under / tab.bar)));
  const pin = changes[sounding(changes, under)];
  const pinX = pin ? Math.max(x + pin.from * px, Math.min(w * lead - px / 2, x + pin.to * px - roomOf(pin, px))) : 0;
  // Only the bars in view, and one each side for a mark that reaches over a bar line. The highlight moves several times
  // a second, and redrawing a whole song for it drops enough frames to slow the song down.
  const first = Math.max(0, pinned - Math.ceil((w * lead) / step) - 1);
  const last = Math.min(t.bars.length, pinned + Math.ceil((w * (1 - lead)) / step) + 2);
  const from = first * tab.bar;
  const seen = (last - first) * tab.bar;
  const part = useMemo(() => cut(tab, from, seen), [tab, from, seen]);
  const loop = useMemo<[number, number] | undefined>(() => (s.loop ? [Math.round(span.from / secPerSlot) - from, Math.round(span.to / secPerSlot) - from] : undefined), [s.loop, span.from, span.to, secPerSlot, from]);
  useLandscapeLock(portrait || sideways);
  const live = useRef({ seek: clock.seek, t });
  useEffect(() => {
    live.current = { seek: clock.seek, t };
  });
  const seekBar = useMemo(() => (i: number) => live.current.seek(timeOfBar(live.current.t, i)), []);

  // Drag scrubs 1:1 and pauses; on release the song lands on what's under the playhead. A tap resumes.
  const clamp = (dx: number) => Math.max(-(slots - shown) * px, Math.min(shown * px, dx));
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (grab.current || !e.isPrimary || e.button !== 0 || (e.target as Element).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    grab.current = { x: e.clientX, id: e.pointerId, moved: false, dx: 0 };
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const g = grab.current;
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x;
    if (!g.moved && Math.abs(dx) < DRAG) return;
    if (!g.moved && clock.playing) clock.toggle();
    g.moved = true;
    g.dx = clamp(dx);
    setDrag(g.dx);
  };
  const end = (e: PointerEvent<HTMLDivElement>, tap: boolean) => {
    const g = grab.current;
    if (!g || e.pointerId !== g.id) return;
    grab.current = null;
    // Lands on the last position the move saw: a system pointercancel needn't carry one.
    // The nearest bar, not the one it's in: a phone shows less than a bar, so a full swipe would fall back to where it began.
    if (g.moved) clock.seek((shown - g.dx / px + tab.bar / 2) * secPerSlot);
    else if (tap && !clock.playing) clock.toggle();
    setDrag(null);
  };

  // A move to the next bar glides, so the eye follows it; further than that there's nothing drawn to glide over.
  const [was, setWas] = useState({ bar: pinned, near: true });
  if (was.bar !== pinned) setWas({ bar: pinned, near: Math.abs(pinned - was.bar) === 1 });
  const settle = !clock.playing && drag === null && !reduced && w > 0 && was.near ? 'rl-settle' : '';
  return (
    <div ref={root} className={`relative flex min-h-0 min-w-0 flex-1 flex-col select-none ${center ? 'justify-center-safe overflow-clip' : 'overflow-x-hidden overflow-y-auto'}`}>
      <div role="status" className="sr-only">
        {said}
      </div>
      <div className="flex shrink-0 rounded-panel bg-cell pl-3">
        <StringNames top={top} gap={gap} height={height} />
        <div
          ref={box}
          role="group"
          aria-label="Tab"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={(e) => end(e, true)}
          onPointerCancel={(e) => end(e, false)}
          className={`rf-fade-x relative min-w-0 flex-1 touch-pan-y overflow-clip ${drag === null ? 'cursor-grab' : 'cursor-grabbing'}`}
          style={{ height }}
        >
          {/* Behind the moving line, so the notes it passes stay readable; the cap sits on the chord row's edge, clear of the top string's chips. */}
          <Playhead top={top} gap={gap} lift={BAND} style={{ left: `${lead * 100}%`, transform: `translateX(calc(-50% + ${reduced ? (at - shown) * px : 0}px))` }} />
          <div className={`absolute inset-y-0 left-0 will-change-transform ${settle}`} style={{ width: slots * px, transform: `translate3d(${x}px,0,0)` }}>
            <div className="absolute inset-y-0" style={{ left: first * step, width: seen * px }}>
              <ChordRow changes={changes} first={first} last={last} labels={labels} from={from} px={px} seek={seekBar} pin={pin} />
              <div className="relative">
                <Staff notes={part.notes} slots={seen} bar={tab.bar} size={gap >= 34 ? 'lg' : 'md'} gapPx={gap} now={now - from} loop={loop} playback bare barNums={false} label={`Tab, ${song.title}`} />
                <Marks notes={part.notes} marks={part.marks} strokes={part.strokes} slots={seen} px={px} gap={gap} top={gap * BAND} now={now - from} behind={Math.floor((w * lead) / px)} />
              </div>
              {lane > 0 && <Counts tab={tab} from={from} slots={seen} px={px} now={now - from} />}
            </div>
          </div>
          {pin && (
            <div className={`pointer-events-none absolute left-0 flex flex-col justify-end pl-1.5 ${settle}`} style={{ height: HEAD, transform: `translate3d(${pinX}px,0,0)` }} aria-hidden>
              <span className="truncate text-footnote font-semibold text-label2">{labels[pin.bar.section]}</span>
              <span className="inline-flex min-h-8 items-baseline gap-1.5 px-0.5 leading-none text-tint-text">
                <ChordLabel c={pin} fit={rollFit(pin, px)} />
              </span>
            </div>
          )}
        </div>
      </div>
      {foot && <div style={{ height: FOOT }} className="shrink-0">{foot(hint && <RotateHint onDone={() => setTurned(true)} />)}</div>}
      {lines && <TabLines t={t} tab={tab} labels={labels} bar={s.bar} part={s.part} changes={changes} need={need.least} seek={seekBar} />}
    </div>
  );
}
