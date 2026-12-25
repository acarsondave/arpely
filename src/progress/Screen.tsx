import { useEffect, type ReactNode } from 'react';
import { APP_PATHS } from '../app/paths';
import { navigate, useSearch } from '../app/router';
import { useShortcuts } from '../app/shortcuts';
import { storageSentence } from '../store/db';
import { library, practisedDays, useLibrary } from '../store/library';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { ChartLineUp, Info } from '../ui/icons';
import { KeyHint } from '../ui/Kbd';
import { useDesktop } from '../ui/media';
import { PaneHeader, ReadingWidth } from '../ui/panes';
import { Seg } from '../ui/Seg';
import { AwardsPane, AwardsSkeleton, warmAwards } from './AwardsPane';
import { History } from './History';
import { Journey } from './Journey';
import { HistoryEmpty, HistorySkeleton, JourneySkeleton, LoadStatus, OverviewSkeleton } from './loading';
import { Overview, ProgressSub } from './Progress';

const VIEWS = [
  { value: 'overview', label: 'Overview' },
  { value: 'journey', label: 'Journey' },
  { value: 'awards', label: 'Awards' },
  { value: 'history', label: 'History' },
] as const;
type View = (typeof VIEWS)[number]['value'];

/** The view rides in the query, so reload and a shared link land on it. */
const viewOf = (search: string): View => {
  const v = new URLSearchParams(search).get('view');
  return VIEWS.find((x) => x.value === v)?.value ?? 'overview';
};
// Replace, not push: the views are tabs of one page, so Back leaves Progress instead of stepping through every tab visited.
const go = (v: View) => navigate(v === 'overview' ? APP_PATHS.progress : `${APP_PATHS.progress}?view=${v}`, { replace: true });

/** Desktop: the views as a segmented tab strip in the page header; [ and ] step through them. */
function Tabs({ view }: { view: View }) {
  const at = VIEWS.findIndex((x) => x.value === view);
  const step = (by: number) => {
    const next = VIEWS[at + by];
    if (next) go(next.value);
  };
  useShortcuts({ '[': () => step(-1), ']': () => step(1) });
  return (
    <KeyHint label="Previous / next view" keys={['[', ']']} side="bottom">
      <nav aria-label="Progress views" className="flex h-11 rounded-full bg-cell2 p-1">
        {VIEWS.map((x) => {
          const on = x.value === view;
          return (
            <button
              key={x.value}
              type="button"
              aria-current={on ? 'page' : undefined}
              onClick={() => go(x.value)}
              className={`h-9 rounded-full px-4 text-subhead font-semibold transition-colors duration-(--dur-fast) ${on ? 'bg-seg-thumb text-label shadow-sm' : 'hover-fill text-label2'}`}
            >
              {x.label}
            </button>
          );
        })}
      </nav>
    </KeyHint>
  );
}

export function Progress() {
  const s = useLibrary();
  const desk = useDesktop();
  const view = viewOf(useSearch());
  useEffect(() => {
    void library.load();
    // Fetch the Awards chunk once the screen is idle (Safari has no requestIdleCallback).
    const t = setTimeout(warmAwards, 1500);
    return () => clearTimeout(t);
  }, []);

  // The view switch stays through loading and an empty library so the desktop header doesn't shift when data arrives.
  let body: ReactNode;
  let tabs = true;
  if (s.status === 'loading') {
    // Awards keeps its own shells and status line: they also cover the medal chunk, which can arrive after the library.
    const Skeleton = { history: HistorySkeleton, journey: JourneySkeleton, awards: null, overview: OverviewSkeleton }[view];
    body = Skeleton ? <Skeleton desk={desk} /> : <AwardsSkeleton />;
  }
  else if (s.status === 'failed') {
    tabs = false;
    body = (
      <EmptyState icon={<Info size={28} />} title="Your practice didn’t load" action={<Button onClick={() => void library.load()}>Try again</Button>}>
        {storageSentence(s.error, 'Arpely')}
      </EmptyState>
    );
  } else if (practisedDays(s).size === 0) {
    body =
      view === 'history' ? (
        <HistoryEmpty desk={desk} />
      ) : (
        <EmptyState icon={<ChartLineUp size={28} />} title="No practice recorded">
          Minutes, streaks and awards build up from your first session.
        </EmptyState>
      );
  } else {
    body = view === 'history' ? <History s={s} /> : view === 'awards' ? <AwardsPane s={s} /> : view === 'journey' ? <Journey s={s} /> : <Overview s={s} />;
  }

  const status = <LoadStatus on={s.status === 'loading' && view !== 'awards'} />;
  if (!desk) {
    return (
      <>
        {status}
        {tabs && <Seg label="Progress views" tone="neutral" options={VIEWS} value={view} onChange={go} className="mb-4" />}
        {body}
      </>
    );
  }
  return (
    <ReadingWidth size="dash" align="start" className="px-8 pt-5 pb-12">
      <PaneHeader title="Progress" sub={<ProgressSub />} actions={tabs && <Tabs view={view} />} className="mb-6" />
      {status}
      {body}
    </ReadingWidth>
  );
}
