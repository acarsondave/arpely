import { Component, lazy, Suspense, type ReactNode } from 'react';
import type { LibraryState } from '../store/library';
import { Button } from '../ui/Button';
import { ArrowClockwise, CloudSlash } from '../ui/icons';
import { InfoTip } from '../ui/InfoTip';
import { Logo } from '../ui/Logo';
import { useDesktop, useOnline } from '../ui/media';
import { LoadStatus } from './loading';
import { Panel } from './Panel';

/** Marks a failed chunk fetch, so the boundary below handles only that and real render bugs reach Crash. */
class ChunkLoadError extends Error {}

const loadAwards = () =>
  import('./Awards').catch((err: unknown) => {
    throw new ChunkLoadError('Awards chunk failed to load', { cause: err });
  });

/**
 * Fetches the Awards chunk while Progress sits idle, so opening the tab rarely shows the skeleton. Only online: a
 * failed import stays in the module map, so warming offline would break a later open after reconnecting.
 */
export const warmAwards = () => {
  if (navigator.onLine) void loadAwards().catch(() => {});
};

// The medal art loads only when Awards opens; the service worker precaches it for offline use.
const Awards = lazy(() => loadAwards().then((m) => ({ default: m.Awards })));

const rows = (n: number) => Array.from({ length: n }, (_, i) => <div key={i} className="skel h-11" />);

/**
 * The Awards cards' shells while the chunk arrives, close to their real heights so nothing jumps when they land. The
 * shells are hidden from assistive tech (their headings aren't content yet); LoadStatus is what's heard.
 */
export function AwardsSkeleton() {
  const desk = useDesktop();
  return (
    <div>
      {desk ? (
        <div aria-hidden className="grid grid-cols-6 items-stretch gap-4 xl:grid-cols-12">
          <Panel desk title="Level" className="col-span-3 h-94 xl:col-span-5">
            <div className="skel size-36 rounded-full" />
          </Panel>
          <Panel desk title="In reach" className="col-span-3 xl:col-span-7">
            <div className="space-y-3">{rows(3)}</div>
          </Panel>
          <Panel desk title="Earned" className="col-span-6 h-60 xl:col-span-12">
            <div className="skel h-36 rounded-card" />
          </Panel>
        </div>
      ) : (
        <div aria-hidden className="space-y-4">
          <div className="skel h-40 rounded-panel" />
          <Panel desk={false} title="In reach">
            <div className="space-y-3">{rows(2)}</div>
          </Panel>
          <Panel desk={false} title="Earned">
            <div className="skel h-36 rounded-card" />
          </Panel>
        </div>
      )}
      <LoadStatus on label="Loading awards" />
    </div>
  );
}

/**
 * A failure stays inline: only this pane is replaced; the tabs keep working.
 * Offline means the chunk was never precached; Reload appears once the device is back online. Reload is a page
 * reload because browsers keep a failed dynamic import in their module map, so importing again in place fails too.
 */
function ChunkFailed() {
  const offline = !useOnline();
  return (
    <div role="alert" className="flex flex-col items-center rounded-panel bg-cell px-6 py-8 text-center">
      {offline ? (
        <span className="grid size-16 place-items-center rounded-2xl bg-cell2 text-label2" aria-hidden>
          <CloudSlash size={34} />
        </span>
      ) : (
        <Logo size={64} broken />
      )}
      <h2 className="mt-4 flex items-center gap-1 text-title3 font-bold tracking-tight">
        {offline ? 'Not downloaded yet' : 'This screen didn’t load'}
        <InfoTip text={offline ? 'This part of Arpely downloads the first time you open it online. Everything else works offline.' : 'A part of the app failed to load, usually after an update. Your practice is untouched.'} />
      </h2>
      {!offline && (
        <div className="mt-5 flex w-full max-w-80">
          <Button className="flex-1" onClick={() => location.reload()}>
            <ArrowClockwise size={18} weight="bold" aria-hidden />
            Reload
          </Button>
        </div>
      )}
    </div>
  );
}

class ChunkBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state = { error: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  componentDidCatch(error: unknown) {
    if (error instanceof ChunkLoadError) console.error(error);
  }

  render() {
    const { error } = this.state;
    if (error === null) return this.props.children;
    // Anything but a missing chunk is a real bug: rethrow it to the app's crash screen.
    if (!(error instanceof ChunkLoadError)) throw error;
    return <ChunkFailed />;
  }
}

export function AwardsPane({ s }: { s: LibraryState }) {
  return (
    <ChunkBoundary>
      <Suspense fallback={<AwardsSkeleton />}>
        <Awards s={s} />
      </Suspense>
    </ChunkBoundary>
  );
}
