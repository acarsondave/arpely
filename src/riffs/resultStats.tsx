import { ArrowRight, Metronome } from '../ui/icons';
import { InfoTip } from '../ui/InfoTip';
import { RAMP } from './follow';

/** The dots span at least this many ms each way, and widen to the furthest note; the shaded band is the ±30 ms that sounds locked in. The scale is a square root, so one stray note can't squeeze the rest or the band. */
const MIN_MS = 60;
const TIGHT_MS = 30;

export function Timing({ spread, around, big }: { spread: number | null; around: readonly number[]; big: boolean }) {
  const w = big ? 180 : 64, h = 26, span = Math.max(MIN_MS, ...around.map(Math.abs)), off = (ms: number) => Math.sign(ms) * Math.sqrt(Math.abs(ms) / span) * (w / 2 - 4);
  return (
    <div className={`flex flex-col gap-1 rounded-card bg-cell px-4 py-3 ${big ? 'min-w-65' : 'min-w-0 flex-1'}`}>
      <div className="flex items-center gap-1 text-footnote font-semibold text-label2">Timing<InfoTip text="How far each note wandered around the click. Smaller is tighter; under ±30 ms sounds locked in." /></div>
      {/* On narrow phones a wide number leaves no room beside it, so the plot drops under it. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className={`num whitespace-nowrap font-bold leading-none ${big ? 'text-title1' : 'text-title2'}`}>{spread === null ? '–' : `±${spread}`}<span className="text-callout font-semibold text-label2"> ms</span></span>
        <svg width={w} height={h} className="shrink-0" aria-hidden>
          <rect x={w / 2 - off(TIGHT_MS)} y={2} width={2 * off(TIGHT_MS)} height={h - 4} rx={6} fill="var(--cell2)" />
          <line x1={w / 2} x2={w / 2} y1={0} y2={h} stroke="var(--label3-graphic)" strokeWidth={1.5} />
          {around.map((o, i) => <circle key={i} cx={w / 2 + off(o)} cy={h / 2 + ((i % 3) - 1) * 6} r={2.5} stroke="var(--cell)" strokeWidth={1} fill={Math.abs(o) > TIGHT_MS ? 'var(--label)' : 'var(--label2)'} />)}
        </svg>
      </div>
    </div>
  );
}

export function Speed({ pct, bpm, next, big }: { pct: number; bpm: number; next?: number; big: boolean }) {
  return (
    <div className={`flex flex-col gap-1 rounded-card bg-cell px-4 py-3 ${big ? 'min-w-65' : 'min-w-0 flex-1'}`}>
      <div className="flex items-center gap-1.5 text-footnote font-semibold text-label2"><Metronome size={15} weight="bold" aria-hidden />Speed reached</div>
      <div className="flex items-baseline gap-2">
        <span className={`num font-bold leading-none ${big ? 'text-title1' : 'text-title2'}`}>{pct}%</span>
        <span className="num text-callout font-semibold text-label2">{bpm} bpm</span>
        {big && next !== undefined && <span className="num ml-auto flex items-center gap-1 text-callout font-semibold text-tint-text"><ArrowRight size={14} weight="bold" className="text-label3" aria-hidden />{next}%</span>}
      </div>
      <div className="relative mt-1 h-1.5 rounded-full bg-cell2" aria-hidden><div className="h-full rounded-full bg-tint" style={{ width: `${((pct - RAMP.start) / (RAMP.max - RAMP.start)) * 100}%` }} /></div>
    </div>
  );
}
