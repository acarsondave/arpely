import { useState } from 'react';
import { Metronome } from '../ui/icons';
import { Button } from '../ui/Button';
import { Link } from '../app/router';
import type { UserRiff } from '../store/db';
import { NEW_RIFF, RIFF_PARAM, riffPath } from './Drill';
import { APP_PATHS } from '../app/paths';
import { DeviceOnly } from './DeviceOnly';
import { useMyRiffs } from './mine';
import { TabStaff } from './tab';

/*
 * The riffs above the songs in the Songs tab, the reader's own
 * and then the ready-made ones, easiest first. Each card is its first bar as a mini tab, the name,
 * speed reached and notes clean.
 */

export const newRiffPath = `${APP_PATHS.songs}?${RIFF_PARAM}=${NEW_RIFF}`;

const DAY = 86_400_000;
/** When a riff was last played, as the library says it: Today, Yesterday, the weekday, then the date. */
export function playedWhen(at: number, now = Date.now()): string {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const days = Math.ceil((start.getTime() - at) / DAY);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return new Date(at).toLocaleDateString('en-GB', { weekday: 'short' });
  return new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/** The query's hit in a riff name, washed in tint as the song rows do. */
function Hit({ text, q }: { text: string; q: string }) {
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i < 0) return <>{text}</>;
  return <>{text.slice(0, i)}<mark className="rf-hit">{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>;
}

function RiffCard({ r, q, desk }: { r: UserRiff; q: string; desk: boolean }) {
  const played = r.playedAt !== undefined;
  const clean = Math.round((r.clean ?? 0) * 100);
  return (
    <Link to={riffPath(r.id)} className="rf-card press flex min-w-0 flex-col gap-2 rounded-card bg-cell p-3 text-left"
      aria-label={`${r.name}. ${played ? `Speed ${r.speed} percent, ${clean} percent clean.` : 'Not played yet.'}`}>
      <div className="rounded-lg bg-cell2/60 px-2 py-1"><TabStaff notes={r.notes.filter((n) => n.t < r.bar)} slots={r.bar} bar={r.bar} beat={r.beat} size="xs" /></div>
      <div className={`line-clamp-2 min-h-[2.6em] font-semibold leading-tight ${desk ? 'text-callout' : 'text-subhead'}`}><Hit text={r.name} q={q.trim()} /></div>
      {played ? (
        <div className="num flex items-center gap-3 text-footnote font-semibold">
          <span className="flex shrink-0 items-center gap-1"><Metronome size={15} weight="bold" className="text-label2" aria-hidden />{r.speed}%</span>
          <span className="flex min-w-0 items-center gap-1.5"><span className="h-1.5 w-8 overflow-hidden rounded-full bg-cell2" aria-hidden><span className="block h-full rounded-full bg-ok" style={{ width: `${clean}%` }} /></span>{clean}%</span>
          {desk && r.playedAt !== undefined && <span className="ml-auto shrink-0 text-label2">{playedWhen(r.playedAt)}</span>}
        </div>
      ) : (
        <div className="flex items-center gap-1.5 text-footnote font-semibold text-tint-text"><span className="size-2 rounded-full bg-tint" aria-hidden />New</div>
      )}
    </Link>
  );
}

type Shelf = { own: readonly UserRiff[]; starters: readonly UserRiff[] };

/** The riffs a search keeps: by name, as songs are kept by title. */
export function useShelf(q: string): Shelf | 'failed' | null {
  const mine = useMyRiffs();
  if (mine.status === 'failed') return 'failed';
  if (mine.status === 'loading') return null;
  const t = q.trim().toLowerCase();
  const kept = (riffs: readonly UserRiff[]) => (t ? riffs.filter((r) => r.name.toLowerCase().includes(t)) : riffs);
  return { own: kept(mine.riffs), starters: kept(mine.starters) };
}

/** A phone lists the songs under the riffs, so it opens on the first few and a tap shows the rest. */
const PHONE_FIRST = 4;

function Cards({ title, riffs, q, desk, first, own = false }: { title: string; riffs: readonly UserRiff[]; q: string; desk: boolean; first?: number; own?: boolean }) {
  const [all, setAll] = useState(false);
  const shown = first && !all && !q.trim() ? riffs.slice(0, first) : riffs;
  return (
    <section aria-label={title}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3">
        <h2 className={`flex items-baseline gap-2 font-bold ${desk ? 'text-title3' : 'text-headline'}`}>{title}<span className="num text-footnote font-semibold text-label2">{riffs.length}</span></h2>
        {own && <DeviceOnly signIn />}
      </div>
      <div className="grid grid-cols-2 gap-3">{shown.map((r) => <RiffCard key={r.id} r={r} q={q} desk={desk} />)}</div>
      {shown.length < riffs.length && (
        <Button kind="plain" size="sm" onClick={() => setAll(true)} className="mt-1 w-full">Show all {riffs.length}</Button>
      )}
    </section>
  );
}

export function RiffShelf({ riffs, q, desk }: { riffs: Shelf | 'failed'; q: string; desk: boolean }) {
  // A failed read costs only this section: the songs below still list.
  if (riffs === 'failed') return <p className="rounded-panel bg-cell px-4 py-3 text-callout text-label2">Riffs couldn’t be read on this device.</p>;
  return (
    <>
      {riffs.own.length > 0 && <Cards title="Your riffs" riffs={riffs.own} q={q} desk={desk} own />}
      {riffs.starters.length > 0 && <Cards title="Riffs to learn" riffs={riffs.starters} q={q} desk={desk} first={desk ? undefined : PHONE_FIRST} />}
    </>
  );
}
