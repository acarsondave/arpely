import type { ReactNode } from 'react';

export function Stat({ icon, value, unit, label, accent, desk }: { icon: ReactNode; value: ReactNode; unit: string; label: string; accent?: boolean; desk: boolean }) {
  const number = (
    <div className="num flex flex-wrap items-baseline gap-x-1 gap-y-1 text-large leading-none font-bold tracking-tight">
      {value}
      <span className="text-subhead font-semibold text-label2">{unit}</span>
    </div>
  );
  if (!desk) {
    return (
      <div className="min-w-0 rounded-card bg-cell p-4 card-edge">
        <div className={accent ? 'text-tint' : 'text-label2'}>{icon}</div>
        <div className="mt-2">{number}</div>
        <div className="mt-1.5 text-footnote text-label2">{label}</div>
      </div>
    );
  }
  return (
    <div className="col-span-3 flex min-w-0 items-center gap-4 rounded-card bg-cell px-5 py-4 card-edge">
      <span className={`grid size-11 shrink-0 place-items-center rounded-2xl ${accent ? 'bg-tint/15 text-tint' : 'bg-cell2 text-label2'}`}>{icon}</span>
      <div className="min-w-0">
        {number}
        <div className="mt-1 truncate text-subhead text-label2">{label}</div>
      </div>
    </div>
  );
}
