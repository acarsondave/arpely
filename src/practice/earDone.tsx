import { useState } from 'react';
import { EAR_SECONDS, partName, partResult } from '../drills/earPlan';
import { INTERVALS, ORDER } from '../ear/notes';
import { standing, TEST_PASSES, today, type EarLog, type EarRun } from '../ear/path';
import { SrLive } from '../ui/feedback';
import { useDesktop } from '../ui/media';

/* What a session of ear training came to. */

type Row = { name: string; value: string; /** Belongs to the row above it. */ part?: boolean };
function rowsOf(runs: readonly EarRun[]): Row[] {
  return runs.flatMap((r) => [
    { name: partName(r), value: partResult(r) },
    ...(r.kind === 'test' ? ORDER.flatMap((id) => (r.per?.[id] ? [{ name: INTERVALS[id].name, value: `${r.per[id][0]} of ${r.per[id][1]}`, part: true }] : [])) : []),
    ...(r.kind === 'tell' ? [{ name: 'First guess right', value: `${r.gut ?? 0} of ${r.asked ?? 0}`, part: true }] : []),
  ]);
}

/** `log` is all of it, this session's runs included. */
export function EarDone({ runs, log }: { runs: readonly EarRun[]; log: EarLog }) {
  const desk = useDesktop();
  const [now] = useState(() => Date.now());
  const rows = rowsOf(runs);
  const head = runs.length > 0 ? 'Done for today' : 'Nothing answered';
  const why = today(log, now, EAR_SECONDS)[0]?.why ?? '';
  const next = standing(log, now).testsPassed >= TEST_PASSES ? 'You’re ready for the real test' : `Next time: ${why.charAt(0).toLowerCase()}${why.slice(1)}`;
  return (
    <div className={`mx-auto flex min-h-0 w-full max-w-(--result-w) flex-col justify-center gap-5 sideways:gap-3 ${desk ? 'mt-auto pt-4' : 'flex-1 py-3'}`}>
      <SrLive>{`${head}. ${rows.map((r) => `${r.name}: ${r.value}`).join('. ')}`}</SrLive>
      <h2 className="shrink-0 text-center text-large leading-tight font-bold tracking-tight sideways:text-title1">{head}</h2>
      {rows.length > 0 && (
        <ul className="thin-scroll min-h-0 overflow-y-auto overscroll-contain rounded-panel bg-cell px-5 py-1.5 card-edge lg:px-8 lg:py-3">
          {rows.map((r, i) => (
            <li key={i} className={`flex items-baseline justify-between gap-4 ${r.part ? 'pb-3 pl-4 text-callout text-label2' : `pt-3 pb-3 text-body font-semibold lg:text-title3 ${i ? 'border-t border-sep' : ''}`}`}>
              <span className="min-w-0">{r.name}</span>
              <span className="num shrink-0">{r.value}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="shrink-0 text-center text-callout text-balance text-label2">
        {runs.some((r) => r.quiet && r.kind === 'learn') && <span className="block">You judged these yourself, so they count half.</span>}
        {next}
      </p>
    </div>
  );
}
