import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { ArrowRight, ArrowsClockwise } from '../ui/icons';
import { Chord } from '../ui/Chord';
import { useDesktop } from '../ui/media';
import { useRow } from './chordRow';

/**
 * One line of a drill's chords. A routine can pick any number, so a line too long for the screen scrolls
 * sideways and fades on the side with more; while the drill runs it keeps the chord at `now` in the middle.
 */
function Line({ role, label, now = -1, count, counted, center = false, children }: { role: 'img' | 'list' | 'group'; label: string; now?: number; count: number; counted?: boolean; center?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const { width, more, scrolled } = useRow(box, count);
  useLayoutEffect(() => {
    const el = box.current;
    const at = el?.querySelectorAll<HTMLElement>('[data-chord]')[now];
    if (el && at) el.scrollLeft = at.offsetLeft - (el.clientWidth - at.offsetWidth) / 2;
  }, [now, width, counted]); // The counts come and go with the mic, and the chips change width with them.
  return (
    // The fade would cut the scroller's own focus ring, so the ring is drawn out here.
    <div className={`${center ? 'max-w-full' : 'w-full'} min-w-0 rounded-card has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-tint`}>
      <div ref={box} role={role} aria-label={label} tabIndex={more || scrolled ? 0 : undefined} className={`thin-scroll relative flex gap-2 overflow-x-auto focus-visible:outline-none! motion-safe:scroll-smooth ${center ? 'items-center justify-center-safe' : ''} ${more && scrolled ? 'fade-x' : more ? 'fade-right' : scrolled ? 'fade-left' : ''}`}>
        {children}
      </div>
    </div>
  );
}

/** The ring as a path: chips joined by arrows, a return arrow closes it. Now is tinted, next is outlined. */
export function RingPath({ ring, now, big }: { ring: readonly string[]; now: number; big?: boolean }) {
  return (
    <Line role="img" label={`Rotation ${ring.join(', ')}, then back to ${ring[0]}`} now={now} count={ring.length} center>
      {ring.map((c, i) => (
        <span key={c} className="flex shrink-0 items-center gap-2">
          <span data-chord className={`grid ${big ? 'h-14 min-w-16 text-title1' : 'h-11 min-w-12 text-title3 tiny-phone:h-9'} place-items-center rounded-full px-3 font-bold ${i === now ? 'bg-tint text-on-tint' : i === (now + 1) % ring.length ? 'bg-cell text-label shadow-[inset_0_0_0_2px_var(--label3-graphic)]' : 'bg-cell2 text-label2'}`}>{c}</span>
          {i < ring.length - 1 && <ArrowRight size={18} weight="bold" className="text-label3" aria-hidden />}
        </span>
      ))}
      <ArrowsClockwise size={22} weight="bold" className="shrink-0 text-label3" aria-hidden />
    </Line>
  );
}

/** Blocks: one chip per shape, done ones keep their count, the live one counts up. */
export function Blocks({ shapes, now, tally }: { shapes: readonly string[]; now: number; tally?: number[] }) {
  return (
    <Line role="list" label="Shapes in this block" now={now} count={shapes.length} counted={!!tally}>
      {shapes.map((c, i) => (
        <span key={c} data-chord role="listitem" className={`flex h-11 min-w-max flex-1 items-center justify-center gap-2 rounded-full px-3 tiny-phone:h-9 text-title3 font-bold ${i === now ? 'bg-tint text-on-tint' : i < now ? 'bg-cell2 text-label2' : 'bg-cell text-label shadow-[inset_0_0_0_1px_var(--sep)]'}`}>
          {c}
          {tally && i <= now && <span className="num text-callout font-semibold">{tally[i]}</span>}
        </span>
      ))}
    </Line>
  );
}

/** The trainer's result: each shape with its clean count. */
export function PerShape({ shapes, tally }: { shapes: readonly string[]; tally: readonly number[] }) {
  const desk = useDesktop();
  return (
    <Line role="group" label="Per shape" count={shapes.length}>
      {shapes.map((c, i) => (
        <div key={c} className={`flex min-w-max flex-1 items-center rounded-card bg-cell py-2 ${desk ? 'gap-3 px-3' : 'flex-col gap-1 px-2'}`}>
          <Chord name={c} width={desk ? 44 : 32} fingers={false} />
          <span className={`flex items-baseline gap-2 text-title3 font-bold ${desk ? 'flex-1 justify-between' : ''}`}>
            {c} <span className="num font-semibold text-label2">{tally[i]}</span>
          </span>
        </div>
      ))}
    </Line>
  );
}
