import { useRef } from 'react';
import { ArrowRight, ArrowsClockwise } from '../ui/icons';
import { Chord } from '../ui/Chord';
import { useDesktop } from '../ui/media';
import { useRow } from './chordRow';

/** The rotation's chords on one line, as the ring reads in order: a long ring scrolls sideways instead of wrapping. */
export function RingChain({ ring }: { ring: readonly string[] }) {
  const desk = useDesktop();
  // The fade is the hint there's more to scroll, so it shows only on an edge the chain actually runs past.
  const chain = useRef<HTMLDivElement>(null);
  const { width, more, scrolled } = useRow(chain, ring.length);
  // Diagrams shrink to fit the measured row (down to a still-readable 52px on a phone) before it scrolls.
  // `join` is an arrow and the gaps round it. The loop icon hangs off the last chord, so `ends` keeps its
  // room on both sides and the diagrams stay centred.
  const { join, ends, max, min } = desk ? { join: 56, ends: 72, max: 120, min: 72 } : { join: 36, ends: 56, max: 80, min: 52 };
  const fits = Math.floor((width - (ring.length - 1) * join - ends) / Math.max(1, ring.length));
  const size = width ? Math.min(max, Math.max(min, fits)) : max;
  // A long name (Fmaj7) at title size is wider than a shrunk diagram and would widen its column past the
  // fit, so below 64px those labels drop to callout, as the compact pool chips do.
  const label = size < 64 && ring.some((c) => c.length > 3) ? 'text-callout' : 'text-title3';
  return (
    <div ref={chain} className={`thin-scroll flex min-h-37 shrink-0 items-end justify-center-safe overflow-x-auto ${more && scrolled ? 'fade-x' : more ? 'fade-right' : scrolled ? 'fade-left' : ''} ${desk ? 'gap-6' : 'gap-2'}`} aria-hidden>
      {ring.map((c, i) => (
        <div key={c} className={`relative flex shrink-0 items-center ${desk ? 'gap-3' : 'gap-2'}`}>
          <div className="flex flex-col items-center gap-1">
            <Chord name={c} width={size} fingers={false} />
            <span className={`${label} font-bold`}>{c}</span>
          </div>
          {i < ring.length - 1 ? (
            <ArrowRight size={20} weight="bold" className="mb-8 text-label3" />
          ) : (
            <span className={`absolute inset-y-0 left-full mb-8 flex items-center ${desk ? 'ml-3' : 'ml-2'}`}>
              <ArrowsClockwise size={desk ? 24 : 20} weight="bold" className="text-label3" />
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
