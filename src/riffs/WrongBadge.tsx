import { useLayoutEffect, useRef } from 'react';
import { X } from '../ui/icons';
import { ghostsAt, type StaffBox } from './ghost';
import type { Live, Note } from './model';

/** The frets that were played instead: a small struck-through badge by each wrong note, clear of the other notes and badges. */
export function WrongBadges({ notes, live, lg, staff: { gap, chip, y0, slots, pre } }: { notes: readonly Note[]; live: Live; lg: boolean; staff: Omit<StaffBox, 'slot'> }) {
  const ref = useRef<HTMLDivElement>(null);
  const wrong = notes
    .flatMap((n, i) => (live[i]?.st === 'wrong' && live[i].was !== undefined ? [{ i, t: n.t, was: live[i].was, fresh: live[i].fresh }] : []))
    .sort((a, b) => a.t - b.t);
  // The marks are new objects on every tick of the clock; the badges only move when this changes.
  const key = wrong.map((b) => `${b.i}:${b.was}`).join();
  // Placed before paint, from the drawn widths: a whole loop on a phone has slots narrower than the badge.
  useLayoutEffect(() => {
    const track = ref.current?.closest<HTMLElement>('[data-track]');
    if (!ref.current || !track || !key) return;
    const drawn = [...ref.current.children].flatMap((el) => {
      const n = el instanceof HTMLElement && notes[Number(el.dataset.note)];
      return n ? [{ el, n }] : [];
    });
    const place = () => {
      const slot = track.offsetWidth / (pre + slots);
      const at = ghostsAt(notes, drawn.map(({ el, n }) => ({ n, w: el.offsetWidth, h: el.offsetHeight })), { slot, gap, chip, y0, slots, pre });
      drawn.forEach(({ el }, i) => {
        el.style.left = `${at[i]?.left}px`;
        el.style.top = `${at[i]?.top}px`;
      });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(track);
    drawn.forEach(({ el }) => ro.observe(el));
    return () => ro.disconnect();
  }, [notes, key, gap, chip, y0, slots, pre]);
  return (
    <div ref={ref} className="contents">
      {wrong.map(({ i, was, fresh }) => (
        <span key={i} data-note={i} className={`num absolute z-1 inline-flex items-center gap-0.5 whitespace-nowrap rounded-full bg-cell2 px-1.5 font-bold leading-none text-label shadow-[0_0_0_2px_var(--cell)] ${fresh ? 'fx-shake' : ''} ${lg ? 'h-7 text-callout' : 'h-6 text-footnote'}`}>
          <X size={lg ? 13 : 11} weight="bold" className="text-bad" aria-hidden /><s className="decoration-[0.1em]">{was}</s>
        </span>
      ))}
    </div>
  );
}
