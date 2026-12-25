import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Repeat } from '../ui/icons';
import { useReducedMotion } from '../ui/media';
import type { Song } from '../plan/songs';
import { barForKey } from './chartKeys';
import { sayBar } from '../plan/barChords';
import { BarChords, widestOf } from './BarChords';
import { range, type SongState } from './songState';
import { chartLines, lineOf, timeOfBar } from './timeline';

/** The chart's label column and widest bar, which also set the width of its column on the page. */
export const LABEL_W = 104;
export const CELL_MAX = 112;

/**
 * The whole song as a grid, 8 bars a line. Every line is the same height; played lines go label2 and
 * only the bar you are on is tinted (plus a 3px edge down a looped section). A bar is a seek target.
 * The chart is one Tab stop (a song has 60 bars or more): it opens on the bar you are on, the arrows move
 * between bars and Enter goes there. Arrows outside the chart still step the song (useSongKeys).
 */
export function ChartGrid({ song, s }: { song: Song; s: SongState }) {
  const [lines] = useState(() => chartLines(s.t, 8));
  const at = lineOf(lines, s.bar);
  const [focused, setFocused] = useState<number | null>(null);
  const stop = focused ?? s.bar;
  const box = useRef<HTMLDivElement>(null);
  const widest = widestOf(song.chords);
  // While the arrows look around the chart, it stops following the music, or the focused bar would scroll away.
  const browsing = useRef(false);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (browsing.current) return;
    box.current?.querySelector('[data-now]')?.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
  }, [at, reduced]);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (focused === null || e.metaKey || e.ctrlKey || e.altKey) return;
    const to = barForKey(lines, focused, e.key);
    if (to === undefined) return;
    // Spent even at an edge, or the arrow would reach the song's own keys and move the music.
    e.preventDefault();
    box.current?.querySelector<HTMLElement>(`[data-bar="${to}"]`)?.focus();
    browsing.current = true;
  };
  const onBlur = () => {
    setFocused(null);
    browsing.current = false;
  };
  return (
    <div ref={box} role="grid" aria-label="Chart, 8 bars a line" onKeyDown={onKeyDown} onBlur={onBlur} className="thin-scroll grid min-h-0 content-start overflow-y-auto rounded-panel bg-cell" style={{ gridTemplateRows: `repeat(${lines.length}, minmax(2.75rem, 1fr))` }}>
      {lines.map((l, li) => {
        const now = li === at;
        const played = li < at;
        const inLoop = s.loop && l.section === s.section;
        const nextInLoop = inLoop && lines[li + 1]?.section === s.section;
        return (
          <div role="row" key={li} data-now={now || undefined} aria-current={now ? 'true' : undefined} className={`relative grid items-stretch ${li ? (l.first ? 'border-t border-sep' : 'border-t border-sep/50') : ''} ${now ? 'bg-cell2/45' : ''}`} style={{ gridTemplateColumns: `${LABEL_W}px repeat(8, minmax(0, 1fr))` }}>
            {inLoop && <span aria-hidden className={`absolute left-0 w-0.75 bg-tint ${l.first ? 'top-2 rounded-t-full' : 'top-0'} ${nextInLoop ? 'bottom-0' : 'bottom-2 rounded-b-full'}`} />}
            <div role="rowheader" className="flex min-w-0 flex-col justify-center pr-2 pl-4 leading-tight">
              {!l.first && <span className="sr-only">{song.sections[l.section]?.label}</span>}
              {l.first && (
                <span className={`flex items-center gap-1 truncate text-subhead font-semibold ${played ? 'text-label2' : ''}`}>
                  {inLoop && <Repeat size={14} weight="bold" className="shrink-0 text-tint-text" aria-label="Looping" />}
                  <span className="truncate">{song.sections[l.section]?.label}</span>
                </span>
              )}
              <span className="num text-footnote text-label2">{range(l)}</span>
            </div>
            {Array.from({ length: 8 }, (_, k) => {
              const b = l.bars[k];
              if (!b) return <div role="gridcell" key={k} />;
              const cur = b.index === s.bar;
              const past = b.index < s.bar;
              const last = b.index === s.t.bars.length - 1;
              return (
                <div role="gridcell" key={k} className={`relative flex min-w-0 border-l border-sep/50 ${last ? 'pr-2.5' : ''}`}>
                  <button
                    type="button"
                    aria-label={`Bar ${b.inSection}, ${sayBar(b)}`}
                    aria-current={cur ? 'true' : undefined}
                    data-bar={b.index}
                    tabIndex={b.index === stop ? 0 : -1}
                    onFocus={() => setFocused(b.index)}
                    onClick={(e) => {
                      s.clock.seek(timeOfBar(s.t, b.index));
                      browsing.current = false;
                      // A mouse click keeps no focus, so the arrows still step the song after it.
                      if (e.detail > 0) e.currentTarget.blur();
                    }}
                    className={`num flex min-w-0 flex-1 items-center rounded-xl px-[clamp(--spacing(1.5),0.7vw,--spacing(3))] font-bold tracking-tight focus-visible:-outline-offset-2! ${cur ? 'text-label' : past ? 'text-label2 hover:text-label' : 'text-label hover:text-tint-text'}`}
                  >
                    <BarChords bar={b} widest={widest} size="clamp(22px, min(2.1vw, 3.9vh), 40px)" on={cur ? s.part : -1} pill="-mx-[0.3em] -my-[0.2em] rounded-xl bg-tint px-[0.3em] py-[0.2em] text-on-tint" />
                  </button>
                  {last && <span role="img" aria-label="End" className="absolute top-1/2 right-1 h-7 w-1.5 -translate-y-1/2 border-x-2 border-label" />}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
