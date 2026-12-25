import { useEffect, useState } from 'react';
import { APP_PATHS } from '../app/paths';
import { navigate } from '../app/router';
import { ANGLE, clipLength, sittingDate, sittingsOf } from '../store/clipNames';
import { storageSentence, type Clip } from '../store/db';
import { library } from '../store/library';
import { EmptyState } from '../ui/EmptyState';
import { Play, VideoCamera } from '../ui/icons';
import { KeyHint } from '../ui/Kbd';
import { Panel } from './Panel';

/** Newest sittings first; the card has room for three rows next to Journey. */
const SHOWN = 3;
const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

/** A sitting row leads with its date, as a song row does with its title, and opens the newest take. */
type Row = { id: string; at: number; newest: Clip; angles: string };

/** A sitting films up to three angles at once, so rows group by sitting rather than listing near-identical takes. */
const rowsOf = (clips: readonly Clip[]): Row[] =>
  sittingsOf(clips)
    .slice(0, SHOWN)
    .map((g) => ({
      id: g.check,
      at: g.at,
      newest: g.clips.reduce((a, b) => (b.at > a.at ? b : a)),
      angles: [...new Set(g.clips.map((c) => c.view))].sort((a, b) => a - b).map((v) => ANGLE[v]).join(' · '),
    }));

/** Plain clicks route in the app; a modified or middle click keeps the browser's new-tab behaviour. */
const inApp = (e: React.MouseEvent, to: string) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  navigate(to);
};

/** The desktop dashboard's latest technique-check sittings, each opening in Footage. `takes` re-reads on a new or removed take. */
export function Recordings({ takes, className = '' }: { takes: number; className?: string }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    library.clips().then(
      (all) => {
        if (!live) return;
        setFailed(null);
        setRows(rowsOf(all));
      },
      (e: unknown) => live && setFailed(storageSentence(e, 'Your takes')),
    );
    return () => {
      live = false;
    };
  }, [takes]);

  const all = (
    <KeyHint label="All takes">
      <a href={APP_PATHS.footage} onClick={(e) => inApp(e, APP_PATHS.footage)} aria-label="All takes" className="hover-fill -my-2 grid h-9 place-items-center rounded-full px-3 text-subhead font-semibold text-tint-text">
        All
      </a>
    </KeyHint>
  );
  return (
    <Panel desk title="Recordings" action={all} className={`flex flex-col ${className}`}>
      {failed ? (
        <p role="alert" className="text-footnote text-bad">{failed}</p>
      ) : rows && rows.length === 0 ? (
        <EmptyState tile icon={<VideoCamera size={20} />} title="No takes yet" />
      ) : (
        <div className="-mx-2 min-h-48">
          {rows?.map((r, _i, rows) => (
            <a
              key={r.id}
              href={`${APP_PATHS.footage}?clip=${r.newest.id}`}
              onClick={(e) => inApp(e, `${APP_PATHS.footage}?clip=${r.newest.id}`)}
              className="hover-fill flex h-16 w-full items-center gap-3 rounded-xl px-2 text-left"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-tint text-on-tint">
                <Play size={18} weight="fill" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body font-semibold">{sittingDate(r.at)}{rows.some((o) => o !== r && sittingDate(o.at) === sittingDate(r.at)) && `, ${clock.format(r.at)}`}</span>
                <span className="block truncate text-footnote text-label2">{r.angles}</span>
              </span>
              <span className="num text-subhead text-label2">{clipLength(r.newest.seconds)}</span>
            </a>
          ))}
        </div>
      )}
    </Panel>
  );
}
