/* How a run's reps split: solid for clean, a lighter wash of the same tint for partial, with a gap so shade isn't all that tells them apart. */

/** The split drawn along `className`'s width. */
export function TwoTone({ clean, partial, className = '' }: { clean: number; partial: number; className?: string }) {
  return (
    <div className={`flex gap-0.5 overflow-hidden rounded-full ${className}`} aria-hidden>
      {clean > 0 && <div className="bg-tint" style={{ flex: `${clean} 0 0` }} />}
      {partial > 0 && <div className="bg-tint-soft" style={{ flex: `${partial} 0 0` }} />}
    </div>
  );
}

/** Seen only: the screen's live region says the split. */
export function RepLegend({ clean, partial, big }: { clean: number; partial: number; big?: boolean }) {
  const part = (n: number, word: string, dot: string) => (
    <span className="inline-flex items-center gap-1.5">
      <span className={`size-2.5 rounded-full ${dot}`} />
      <b className="font-semibold text-label">{n}</b> {word}
    </span>
  );
  return (
    <div className={`num flex items-center gap-3 ${big ? 'text-callout' : 'text-footnote'} text-label2`} aria-hidden>
      {part(clean, 'clean', 'bg-tint')}
      {partial > 0 && part(partial, 'partial', 'bg-tint-soft')}
    </div>
  );
}
