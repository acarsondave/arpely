/* Practice video's Storage card: what the kept footage weighs against the cap, the near-cap
   warning with Free, and what Free let go. Pinned clips sit outside the cap, so they're named beside it. */
import { useState, type RefObject } from 'react';
import { CAP_BYTES, freeable, NEAR_BYTES } from '../store/clipNames';
import { storageSentence } from '../store/db';
import { library } from '../store/library';
import { CheckCircle } from '../ui/icons';
import { ErrLine } from '../ui/ErrLine';
import { Lane, mb, type Footage } from './videoParts';

const GB = `${CAP_BYTES / 1e9} GB`;

export function Storage({ f, takes, desk, ref }: { f: Footage; takes: number; desk: boolean; ref: RefObject<HTMLElement | null> }) {
  // What the last Free let go, while nothing else has changed the footage since.
  const [freed, setFreed] = useState<{ count: number; bytes: number; takes: number } | null>(null);
  // Free stays pressed from the tap until the footage it freed reloads, so a stale Free can't run twice.
  const [busy, setBusy] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const spare = freeable(f.clips).reduce((n, c) => n + c.video.size, 0);
  const near = f.ready && f.counted >= NEAR_BYTES && spare > 0;
  const pressed = busy !== null && busy === takes;
  const free = () => {
    if (pressed) return;
    setBusy(takes);
    library.freeClips().then(
      (r) => {
        // Nothing went, so footage won't reload to release the button.
        if (r.count === 0) setBusy(null);
        setErr(null);
        setFreed({ ...r, takes: library.get().footageTakes });
        // The Free button goes with the warning; focus stays on the card it was in.
        ref.current?.focus();
      },
      (e: unknown) => {
        setBusy(null);
        setErr(storageSentence(e));
      },
    );
  };
  const pinned = f.pinned > 0 ? ` + ${mb(f.pinned)} pinned` : '';
  return (
    <section ref={ref} tabIndex={-1} aria-label="Storage" className={`rounded-card bg-cell card-edge ${desk ? 'p-5' : 'p-4'}`}>
      {desk && (
        <h2 className="mb-3 flex min-h-8 items-center text-callout font-semibold">Storage</h2>
      )}
      <div className="flex items-baseline justify-between gap-3">
        <span className="num text-title3 font-bold">{f.ready ? mb(f.counted) : '–'}</span>
        <span className="num truncate text-footnote text-label2">of {GB}{pinned}</span>
      </div>
      <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-cell2" role={f.ready ? 'img' : undefined} aria-hidden={!f.ready || undefined} aria-label={f.ready ? `Songs ${mb(f.songs)}, technique ${mb(f.counted - f.songs)}, of ${GB}${pinned}` : undefined}>
        <Lane bytes={f.songs} className="bg-(--lane-songs)" />
        <Lane bytes={f.counted - f.songs} className={`bg-(--lane-picking) ${f.songs ? 'ml-0.5' : ''}`} />
      </div>
      <div className="mt-2 flex gap-4 text-footnote text-label2" aria-hidden>
        <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-micro bg-(--lane-songs)" />Songs</span>
        <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-micro bg-(--lane-picking)" />Technique</span>
      </div>
      {f.failed && <p role="alert" className="mt-2 text-footnote text-bad">Couldn’t read the videos on this device.</p>}
      {near && (
        <ErrLine className="mt-3"
          tone="warn"
          action={
            <button type="button" disabled={pressed} onClick={free} className={`press num shrink-0 rounded-full text-subhead font-semibold text-tint-text disabled:opacity-50 ${desk ? 'h-9 px-3.5 hover-fill' : 'h-11 px-3'}`}>
              Free {mb(spare)}
            </button>
          }
        >
          {`Near your ${GB} cap`}
        </ErrLine>
      )}
      {/* Always there, so screen readers announce the line when it fills. */}
      <div role="status">
        {freed && !near && freed.takes === takes && (
          <div className="mt-3 flex min-h-11 items-center gap-2 text-subhead font-medium">
            <CheckCircle size={20} weight="fill" className="shrink-0 text-ok" aria-hidden />
            <span className="num">{`${freed.count} older ${freed.count === 1 ? 'video' : 'videos'} removed · ${mb(freed.bytes)}`}</span>
          </div>
        )}
      </div>
      {err && <ErrLine className="mt-3">{err}</ErrLine>}
    </section>
  );
}
