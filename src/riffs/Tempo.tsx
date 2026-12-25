import { ArrowRight, Minus, Plus, Trophy } from '../ui/icons';
import { InfoTip } from '../ui/InfoTip';
import { RAMP } from './follow';

/* The drill's tempo: the percent and bpm, the clean-pass dots toward the next step, and the slider. */

/** Ticks on the slider: the ramp's steps between start and full tempo. */
const TICKS = Array.from({ length: (RAMP.max - RAMP.start) / RAMP.step - 1 }, (_, i) => RAMP.start + RAMP.step * (i + 1));

/** Tempo as a slider from the ramp's start to the riff's own tempo; ticks are the steps it takes. The trophy marks the best reached. */
function TempoSlider({ pct, auto, prev, best, big, onStep, bpm }: { pct: number; auto: boolean; prev?: number; best: number; big: boolean; onStep: (by: number) => void; bpm: (p: number) => number }) {
  const at = (p: number) => ((Math.max(RAMP.start, p) - RAMP.start) / (RAMP.max - RAMP.start)) * 100;
  return (
    <div className="flex items-center gap-4">
      <button aria-label="Slower" disabled={pct <= RAMP.start} onClick={() => onStep(-RAMP.step)} className="press grid size-11 shrink-0 place-items-center rounded-full bg-cell2 text-label disabled:text-label3"><Minus size={18} weight="bold" /></button>
      <div className="relative h-11 min-w-0 flex-1" role="meter" aria-label="Tempo" aria-valuemin={RAMP.start} aria-valuemax={RAMP.max} aria-valuenow={pct} aria-valuetext={`${pct} percent, ${bpm(pct)} bpm${auto ? ', eased off from last time' : ''}`}>
        <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-cell2" />
        <div className="rf-thumb absolute left-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-tint" style={{ width: `${at(pct)}%` }} />
        {TICKS.map((p) => <span key={p} className={`absolute top-1/2 size-1 -translate-x-1/2 -translate-y-1/2 rounded-full ${p <= pct ? 'bg-on-tint/60' : 'bg-label3'}`} style={{ left: `${at(p)}%` }} aria-hidden />)}
        {prev !== undefined && <span className="absolute top-1/2 h-4 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-label2" style={{ left: `${at(prev)}%` }} aria-hidden />}
        {best > RAMP.start && <Trophy size={big ? 16 : 14} weight="fill" className="absolute top-0 -translate-x-1/2 text-label2" style={{ left: `${at(best)}%` }} aria-label={`Best ${best} percent`} />}
        <span className="rf-thumb absolute top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-tint bg-knob shadow" style={{ left: `${at(pct)}%` }} aria-hidden />
      </div>
      <button aria-label="Faster" disabled={pct >= RAMP.max} onClick={() => onStep(RAMP.step)} className="press grid size-11 shrink-0 place-items-center rounded-full bg-cell2 text-label disabled:text-label3"><Plus size={18} weight="bold" /></button>
    </div>
  );
}

/** Clean passes toward the next step: two dots, then the tempo they unlock. */
function Passes({ n, pct, big }: { n: number; pct: number; big: boolean }) {
  if (pct >= RAMP.max) return null;
  const next = Math.min(RAMP.max, pct + RAMP.step);
  return (
    <span className={`num flex items-center gap-1.5 font-semibold text-label2 ${big ? 'text-callout' : 'text-footnote'}`} role="group" aria-label={`${n} of ${RAMP.cleanToStep} clean passes. Next step ${next} percent.`}>
      {Array.from({ length: RAMP.cleanToStep }, (_, i) => <span key={i} className={`size-3 rounded-full ${i < n ? 'bg-ok' : 'shadow-[inset_0_0_0_2px_var(--label3-graphic)]!'}`} aria-hidden />)}
      <ArrowRight size={14} weight="bold" className="text-label3" aria-hidden />{next}%
      <span className="-ml-1"><InfoTip text="Two clean passes in a row step the tempo up 5%, toward the riff's own tempo. A slip resets the dots, never the tempo." /></span>
    </span>
  );
}

export function TempoBlock({ pct, auto, prev, best, clean, bpm, big, onStep }: { pct: number; auto: boolean; prev?: number; best: number; clean: number; bpm: (p: number) => number; big: boolean; onStep: (by: number) => void }) {
  return (
    <div className="flex flex-col gap-2 sideways:col-span-2 sideways:flex-row sideways:items-center sideways:gap-6 sideways:*:min-w-0 sideways:*:flex-1">
      <div className="flex items-end justify-between gap-3">
        <div className="flex items-baseline gap-2">
          {prev !== undefined && <span className={`num flex items-center gap-1.5 font-semibold text-label2 ${big ? 'text-title3' : 'text-headline'}`}><s className="decoration-2">{prev}%</s><ArrowRight size={big ? 18 : 15} weight="bold" className="text-tint-text" aria-hidden /></span>}
          <span key={pct} className={`num font-bold leading-none tracking-tight ${prev !== undefined ? 'rf-step' : ''} ${big ? 'text-display-s' : 'text-title1'}`}>{pct}%</span>
          <span className={`num font-semibold ${auto ? 'text-tint-text' : 'text-label2'} ${big ? 'text-callout' : 'text-footnote'}`}>{bpm(pct)} {auto ? 'auto bpm' : 'bpm'}</span>
        </div>
        <Passes n={clean} pct={pct} big={big} />
      </div>
      <TempoSlider pct={pct} auto={auto} prev={prev} best={best} big={big} onStep={onStep} bpm={bpm} />
    </div>
  );
}
