import { memo, useEffect, useMemo, useRef } from 'react';
import { sayBar } from '../plan/barChords';
import type { Change } from './chordFit';
import { LineChords } from './ChordRow';
import { useReducedMotion } from '../ui/media';
import type { SongState } from '../songs/songState';
import { chartLines, lineOf, type ChartLine } from '../songs/timeline';
import { cut, type SongTab } from './chartTab';
import { Marks } from './marks';
import { BARE_TOP, TabStaff, useWidth } from './tab';

/*
 * The song's tab as still lines under the roll, the way the Chords view sets out its chart: the roll says what to play
 * now, these say what the next few lines hold. The line being played sits at the top; a tap on a bar goes there.
 */

const GAP = { min: 16, max: 22 }; // between strings: the lines spread to fill the height they're given
const LABEL = 28; // a section name over its first line
const NAMES = 26; // the chord row
const REST = 8; // under each line
const STAFF = BARE_TOP + 5.7; // in string gaps
const rowH = (l: ChartLine, gap: number) => (l.first ? LABEL : 0) + NAMES + STAFF * gap + REST;
/** The least height worth giving the lines: a section name and one line. */
export const LINE_MIN = Math.ceil(LABEL + NAMES + STAFF * GAP.min + REST);
const SLOT_MIN = 18; // slots narrower than this run neighbouring frets together

const Line = memo(function Line({ l, tab, px, gap, bar, part, changes, label, seek }: { l: ChartLine; tab: SongTab; px: number; gap: number; bar: number | null; part: number; changes: readonly Change[]; label: string | undefined; seek: (bar: number) => void }) {
  const first = l.bars[0]?.index ?? 0;
  const slots = l.bars.length * tab.bar;
  const { notes, marks, strokes } = useMemo(() => cut(tab, first * tab.bar, slots), [tab, first, slots]);
  const step = tab.bar * px;
  return (
    <div data-line className="[content-visibility:auto]" style={{ height: rowH(l, gap) }}>
      {l.first && (
        <div className="truncate pt-1 pl-1.5 text-footnote font-semibold text-label2" style={{ height: LABEL }}>
          {label}
        </div>
      )}
      <div className="relative" style={{ width: slots * px }}>
        <div className="relative" style={{ height: NAMES }} aria-hidden>
          <LineChords changes={changes} bars={l.bars} from={first * tab.bar} px={px} on={changes.filter((c) => c.bar.index === bar)[part]} />
        </div>
        <div className="relative">
          <TabStaff notes={notes} slots={slots} bar={tab.bar} size="sm" gapPx={gap} bare barNums={false} label={`Bars ${first + 1} to ${first + l.bars.length}`} />
          <Marks notes={notes} marks={marks} strokes={strokes} slots={slots} px={px} gap={gap} top={gap * BARE_TOP} />
        </div>
        {l.bars.map((b, i) => (
          // Out of the tab order: the scrubber seeks by keyboard. Its tint lies over the notes, whose own backing would punch holes in it.
          <button key={b.index} type="button" tabIndex={-1} aria-label={`Bar ${b.index + 1}, ${sayBar(b)}`} aria-current={b.index === bar ? 'true' : undefined} onClick={() => seek(b.index)} className={`absolute inset-y-0 rounded-xl ${b.index === bar ? 'bg-tint/12' : 'hover-fill'}`} style={{ left: i * step, width: step }} />
        ))}
      </div>
    </div>
  );
});

/** Memoised: the clock ticks every frame, the lines only change with the chord. */
export const TabLines = memo(function TabLines({ t, tab, labels, bar, part, changes, need, seek }: { t: SongState['t']; tab: SongTab; labels: readonly (string | undefined)[]; bar: number; part: number; changes: readonly Change[]; need: number; seek: (bar: number) => void }) {
  const [room, w, h] = useWidth<HTMLDivElement>();
  const box = useRef<HTMLDivElement>(null);
  const per = [4, 2].find((n) => w / n / tab.bar >= Math.max(SLOT_MIN, need)) ?? 1;
  const lines = useMemo(() => chartLines(t, per), [t, per]);
  const px = w / per / tab.bar;
  const at = lineOf(lines, bar);
  // Sized as if every line had a section name, so the lines keep one size as the song moves through them.
  const each = h / Math.max(1, Math.floor(h / LINE_MIN));
  const gap = Math.max(GAP.min, Math.min(GAP.max, px, (each - LABEL - NAMES - REST) / STAFF));
  // Whole lines only: one cut through its strings can't be read, and looks broken.
  let view = 0;
  for (const l of lines.slice(at)) {
    if (view && view + rowH(l, gap) > h) break;
    view += rowH(l, gap);
  }
  const last = lines.at(-1);
  const reduced = useReducedMotion();
  const was = useRef(at);
  useEffect(() => {
    const row = box.current?.querySelectorAll<HTMLElement>('[data-line]')[at];
    if (!row) return;
    box.current?.scrollTo({ top: row.offsetTop, behavior: !reduced && was.current !== at ? 'smooth' : 'auto' });
    was.current = at;
  }, [at, per, w, gap, reduced]);
  return (
    <div ref={room} className="min-h-0 flex-1">
      <div ref={box} role="region" tabIndex={0} aria-label="Whole song" className="thin-scroll relative overflow-y-auto overscroll-contain rounded-panel focus-visible:-outline-offset-2!" style={{ height: view }}>
        {w > 0 && lines.map((l, i) => <Line key={l.bars[0]?.index ?? i} l={l} tab={tab} px={px} gap={gap} bar={i === at ? bar : null} part={i === at ? part : 0} changes={changes} label={labels[l.section]} seek={seek} />)}
        {/* Room for the last line to reach the top like every other. */}
        {last && <div style={{ height: Math.max(0, view - rowH(last, gap)) }} />}
      </div>
    </div>
  );
});
