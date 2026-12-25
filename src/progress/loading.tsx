import { useEffect, useState, type ReactNode } from 'react';
import { APP_PATHS } from '../app/paths';
import { navigate } from '../app/router';
import { Button } from '../ui/Button';
import { Panel } from './Panel';

/** The loading chart's bars, as shares of the tallest, so it reads as a chart before the numbers land. */
const SKEL_BARS = [55, 80, 65, 90, 40, 70, 100, 45] as const;
const DESK_GRID = 'grid grid-cols-6 items-stretch gap-4 xl:grid-cols-12';

const rows = (n: number, h = 'h-11', gap = 'space-y-3') => (
  <div className={gap}>
    {Array.from({ length: n }, (_, i) => (
      <div key={i} className={`skel ${h}`} />
    ))}
  </div>
);

/**
 * A view's shape while the library loads. The shells are hidden from assistive tech (their headings would read as
 * content); LoadStatus carries the announcement instead.
 */
const Shell = ({ desk, children }: { desk: boolean; children: ReactNode }) => (
  <div aria-hidden className={desk ? DESK_GRID : 'space-y-4'}>
    {children}
  </div>
);

/**
 * The screen's one status line. Screen readers skip text a live region is born with, so it mounts empty and the
 * words land a frame later; it stays mounted, so a retry's return to loading is announced too.
 */
export function LoadStatus({ on, label = 'Loading your practice' }: { on: boolean; label?: string }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const f = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(f);
  }, []);
  return (
    <p role="status" className="sr-only">
      {on && ready ? label : ''}
    </p>
  );
}

export function HistorySkeleton({ desk }: { desk: boolean }) {
  return (
    <Shell desk={desk}>
      <Panel desk={desk} className={desk ? 'col-span-6 xl:col-span-12' : undefined} title="Weeks" hint="min / week">
        {/* The padding is the real chart's numbers and dates, so the bars stand where the real ones will. */}
        <div className={`flex h-40 items-end pt-6 pb-9.5 ${desk ? 'gap-3' : 'gap-2'}`}>
          {SKEL_BARS.map((h, i) => (
            <span key={i} className={`skel w-full ${desk ? 'max-w-12' : 'max-w-9'}`} style={{ height: `${h}%` }} />
          ))}
        </div>
      </Panel>
      <Panel desk={desk} className={desk ? 'col-span-3 xl:col-span-5' : undefined} title="Days">
        {desk ? rows(5, 'h-11', 'space-y-2.5') : rows(4)}
      </Panel>
      {/* The real day panel: a title1 date and its results, p-6, so the swap doesn't move the card's edges or its first line. */}
      {desk && (
        <section className="col-span-3 rounded-card bg-cell p-6 card-edge xl:col-span-7">
          <div className="skel h-9 w-48" />
          <div className="mt-7">{rows(3, 'h-14')}</div>
        </section>
      )}
    </Shell>
  );
}

export function OverviewSkeleton({ desk }: { desk: boolean }) {
  // The Stat cards' own heights (padding, icon, number, label), so nothing below moves when they land.
  const stat = desk ? 'skel col-span-3 h-23 rounded-card' : 'skel h-31 rounded-card';
  const stats = [0, 1, 2, 3].map((i) => <div key={i} className={stat} />);
  if (desk)
    return (
      <Shell desk>
        {stats}
        <Panel desk className="col-span-6 xl:col-span-7" title="Practice days">
          <div className="skel h-36" />
        </Panel>
        <Panel desk className="col-span-6 xl:col-span-5" title="By lane">
          <div className="skel h-36" />
        </Panel>
      </Shell>
    );
  return (
    <Shell desk={false}>
      <div className="grid grid-cols-2 gap-3">{stats}</div>
      <Panel desk={false} title="Practice days">
        <div className="skel h-32" />
      </Panel>
      <Panel desk={false} title="One-Minute Changes">
        {rows(2)}
      </Panel>
    </Shell>
  );
}

export function JourneySkeleton({ desk }: { desk: boolean }) {
  return (
    <Shell desk={desk}>
      {!desk && <div className="skel h-64 rounded-panel" />}
      <Panel desk={desk} title="Course" hint="Grade 1" className={desk ? 'col-span-3 xl:col-span-4' : ''}>
        {rows(5, 'h-12')}
      </Panel>
      {desk && <div className="skel col-span-3 h-96 rounded-card xl:col-span-8" />}
    </Shell>
  );
}

/** Before the first tick: dashed bars where the chart will be, and the one thing to do about it. */
export function HistoryEmpty({ desk }: { desk: boolean }) {
  return (
    <section aria-label="History" className={`${desk ? 'rounded-card py-20' : 'rounded-panel py-10'} bg-cell px-5 text-center card-edge`}>
      <div className={`mx-auto flex items-end justify-center ${desk ? 'h-28 w-80 gap-3' : 'h-20 max-w-60 gap-2'}`} aria-hidden>
        {(desk ? [30, 50, 40, 65, 45, 70, 35, 55] : [30, 50, 40, 65, 45]).map((h, i) => (
          <span key={i} className={`dashed rounded-lg ${desk ? 'w-7' : 'w-6'}`} style={{ height: `${h}%` }} />
        ))}
      </div>
      <h2 className={`font-bold tracking-tight ${desk ? 'mt-6 text-title2' : 'mt-4 text-title3'}`}>No practice yet</h2>
      <Button size={desk ? 'desk' : 'md'} className={`mx-auto ${desk ? 'mt-5' : 'mt-4'}`} onClick={() => navigate(APP_PATHS.today)}>
        Start today’s session
      </Button>
    </section>
  );
}
