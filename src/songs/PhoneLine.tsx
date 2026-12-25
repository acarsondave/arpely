import { BarChords } from './BarChords';
import { range } from './songState';
import type { ChartLine } from './timeline';

/** A chart line on the phone. The line you are on is the tinted one and the biggest; the bar you are on is inverted in it. */
export function PhoneLine({ l, d, bar, part, widest, label }: { l: ChartLine; d: number; bar: number; part: number; widest: number; label?: string }) {
  const now = d === 0;
  const size = now ? 32 : d === 1 ? 26 : 22;
  const fade = now ? 1 : d < 0 ? 0.4 : d === 1 ? 0.95 : 0.7;
  return (
    <div className={`flex items-center px-3 ${now ? 'rounded-card bg-tint text-on-tint shadow-lg shadow-tint/20' : 'border-b border-sep/60'}`} style={{ flex: now ? '1.6 1 0' : '1 1 0', minHeight: '3rem' }} aria-current={now ? 'true' : undefined}>
      <div className="w-14 shrink-0 leading-tight">
        {label && <div className={`truncate text-footnote font-semibold ${now ? '' : 'text-label2'}`}>{label}</div>}
        <div className={`num text-footnote ${now ? '' : 'text-label2'}`}>{range(l)}</div>
      </div>
      <div className="grid flex-1 items-center self-stretch" style={{ gridTemplateColumns: `repeat(4, minmax(0,1fr))`, opacity: fade }}>
        {l.bars.map((b) => (
          <div key={b.index} className={`flex h-full min-w-0 items-center border-l pl-2 ${now ? 'border-on-tint/15' : 'border-sep'}`}>
            <span className="flex min-w-0 flex-1 font-bold tracking-tight">
              <BarChords bar={b} widest={widest} size={`${size}px`} on={now && b.index === bar ? part : -1} pill="-mx-1 -my-1 rounded-xl bg-on-tint px-1 py-1 text-tint" />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
