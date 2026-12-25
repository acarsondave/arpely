import { memo } from 'react';
import { ChordName } from '../songs/BarChords';
import type { ChartBar } from '../songs/timeline';
import { fitName, type Change, type Fit } from './chordFit';

/* The chord names over the tab, each above the slot it comes in on. */

export const HEAD = 60; // section label + chord row above the staff
const PIN = 100; // the least room the pinned chord keeps before the next one pushes it off, where its own beats are that wide
const FULL = 20; // title3
const LINE = 17; // headline

/** How a chord's name is set in the roll, pinned or not, and the room it keeps while it's pinned. */
export const rollFit = (c: Change, px: number) => fitName(c, (c.to - c.from) * px, FULL);
export const roomOf = (c: Change, px: number) => Math.min((c.to - c.from) * px, Math.max(PIN, rollFit(c, px).width));

/** Bar number first: after the chord, "G 7" reads as G7. A quieter tier than the chord, so the two stay apart. */
export const ChordLabel = ({ c, fit, tier = 'text-title3' }: { c: Change; fit: Fit; tier?: string }) => (
  <>
    {fit.num && (
      <span className="num text-footnote font-medium text-label3" aria-hidden>
        {c.bar.index + 1}
      </span>
    )}
    {/* The outer span keeps the row's full size, so a name set smaller stays on the same baseline. */}
    <span className={`font-bold tracking-tight whitespace-nowrap ${tier}`}>
      <span style={{ fontSize: fit.size }}>
        <ChordName c={c.chord} scale={fit.scale} whole />
      </span>
    </span>
  </>
);

type RowProps = { changes: readonly Change[]; first: number; last: number; labels: readonly (string | undefined)[]; from: number; px: number; seek: (bar: number) => void; pin: Change | undefined };

/** Every chord in view but the one being played, which is pinned; a tap seeks to its bar. Memoised on the song, not the clock. */
export const ChordRow = memo(function ChordRow({ changes, first, last, labels, from, px, seek, pin }: RowProps) {
  return (
    <div className="relative" style={{ height: HEAD }}>
      {changes
        .filter(({ bar }) => bar.index >= first && bar.index < last)
        .map((c) => (
          <div key={c.from} className={`absolute bottom-0 flex flex-col pl-1.5 ${c === pin ? 'invisible' : ''}`} style={{ left: (c.from - from) * px }}>
            {c.lead && c.bar.inSection === 1 && <span className="truncate text-footnote font-semibold text-label2">{labels[c.bar.section]}</span>}
            {/* Out of the tab order (the scrubber seeks by keyboard); the hit area grows to 44 px. */}
            <button type="button" tabIndex={-1} aria-label={`Bar ${c.bar.index + 1}, ${c.chord}`} onClick={() => seek(c.bar.index)} className="press relative inline-flex min-h-8 items-baseline gap-1.5 self-start rounded-lg px-0.5 leading-none before:absolute before:-inset-x-2 before:-inset-y-1.5 hover:text-tint-text">
              <ChordLabel c={c} fit={rollFit(c, px)} />
            </button>
          </div>
        ))}
    </div>
  );
});

/** The names over a line of the whole-song tab: `bars`, from slot `from`. `on` is the one being played. */
export const LineChords = ({ changes, bars, from, px, on }: { changes: readonly Change[]; bars: readonly ChartBar[]; from: number; px: number; on: Change | undefined }) =>
  changes
    .filter((c) => bars.includes(c.bar))
    .map((c) => (
      <span key={c.from} className={`absolute bottom-0 flex items-baseline gap-1.5 ${c.lead ? 'pl-1.5' : 'pl-0.5'} ${c === on ? 'text-tint-text' : ''}`} style={{ left: (c.from - from) * px }}>
        <ChordLabel c={c} fit={fitName(c, (c.to - c.from) * px, LINE)} tier="text-headline" />
      </span>
    ));
