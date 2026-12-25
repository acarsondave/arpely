import { memo, useEffect, useMemo, useRef } from 'react';
import { cut, type Stroke } from './chartTab';
import { Playhead, StringNames } from './line';
import { Marks } from './marks';
import { countRow, grainOf, type Count } from './count';
import type { Live, Mark, Note } from './model';
import { MD_GAP, TabStaff, useWidth } from './tab';

/* The tab being written, set out in rows of whole bars at a size that can be read, with a tap to put the caret on any slot. */

const NAMES = 24; // StringNames' column
const topOf = (gap: number) => gap + 6; // TabStaff with bar numbers puts the first string a gap and a bit down
/** Notes closer than this crush a long riff into a smudge. */
const NOTE_MIN = 24;
const NONE: readonly Stroke[] = [];
const Staff = memo(TabStaff);

type Tab = { notes: readonly Note[]; marks: readonly Mark[]; bar: number; beat?: number; err?: { s: number; t: number }; caret?: number; now?: number; onPick?: (slot: number) => void; /** String spacing. */ gap?: number };

function Row({ notes, marks, bar, beat, counts, err, caret, now, onPick, gap = MD_GAP, from, count, px }: Tab & { counts: readonly Count[]; from: number; count: number; px: number }) {
  const [start, slots] = [from * bar, count * bar];
  const row = useRef<HTMLDivElement>(null);
  const top = topOf(gap);
  const inRow = (t: number | undefined) => t !== undefined && t >= start && t < start + slots;
  const mine = useMemo(() => cut({ notes, marks, strokes: NONE }, start, slots), [notes, marks, start, slots]);
  // A string's notes past a bad character can't be trusted yet.
  const live = useMemo<Live | undefined>(() => (err ? Object.fromEntries(mine.notes.map((n, i) => [i, { st: n.s === err.s && n.t + start >= err.t ? ('missed' as const) : ('todo' as const) }])) : undefined), [mine, err, start]);
  const bad = useMemo(() => (err && err.t >= start && err.t < start + slots ? { s: err.s, t: err.t - start } : undefined), [err, start, slots]);
  const said = useMemo(() => counts.slice(start, start + slots), [counts, start, slots]);
  const playing = inRow(now);
  const slot = playing && now !== undefined ? Math.floor(now) - start : undefined;
  useEffect(() => {
    if (playing) row.current?.scrollIntoView({ block: 'nearest' });
  }, [playing]);
  return (
    <div ref={row} className="flex">
      <StringNames top={top} gap={gap} />
      <div className="relative" style={{ width: slots * px }}>
        {playing && now !== undefined && <Playhead top={top} gap={gap} style={{ left: (now - start + 0.5) * px, transform: 'translateX(-50%)' }} />}
        <Staff notes={mine.notes} slots={slots} bar={bar} beat={beat} counts={said} size="md" gapPx={gap} barFrom={from + 1} caret={inRow(caret) && caret !== undefined ? caret - start : undefined} err={bad} live={live} now={slot} playback={playing} bare label={`Bars ${from + 1} to ${from + count}, ${mine.notes.length} notes`} />
        <Marks notes={mine.notes} marks={mine.marks} strokes={NONE} slots={slots} px={px} gap={gap} top={top} now={slot} />
        {onPick &&
          Array.from({ length: count }, (_, i) => (
            // Out of the tab order: the arrow keys and the bar buttons move the caret by keyboard.
            <button key={i} type="button" tabIndex={-1} aria-label={`Go to bar ${from + i + 1}`} onClick={(e) => onPick(start + i * bar + Math.max(0, Math.min(bar - 1, Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left) / px))))} className="absolute inset-y-0 cursor-pointer" style={{ left: i * bar * px, width: bar * px }} />
          ))}
      </div>
    </div>
  );
}

/** `around`: show only the rows about this slot (the one before it, for context), so the frets being tapped stay on the same screen. */
export function Rows({ slots, around, max = 4, ...tab }: Tab & { slots: number; around?: number; max?: 1 | 4 }) {
  const [box, w] = useWidth<HTMLDivElement>();
  const { notes, bar, beat } = tab;
  const counts = useMemo(() => countRow({ notes, slots, bar, beat }), [notes, slots, bar, beat]);
  const least = NOTE_MIN / grainOf({ notes, bar, beat });
  const per = [4, 2].find((n) => n <= max && (w - NAMES) / n / tab.bar >= least) ?? 1;
  const bars = Math.max(1, Math.ceil(slots / tab.bar));
  const all = Array.from({ length: Math.ceil(bars / per) }, (_, i) => i);
  const at = around === undefined ? 0 : Math.min(all.length - 1, Math.floor(around / tab.bar / per));
  const top = max === 1 ? at : Math.max(0, Math.min(at - 1, all.length - max));
  const shown = around === undefined ? all : all.slice(top, top + max);
  return (
    <div ref={box} className="flex flex-col gap-2">
      {w > 0 && shown.map((i) => <Row key={i} {...tab} counts={counts} from={i * per} count={Math.min(per, bars - i * per)} px={(w - NAMES) / per / tab.bar} />)}
    </div>
  );
}
