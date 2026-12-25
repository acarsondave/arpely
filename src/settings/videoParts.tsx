/* Practice video's parts: what the kept footage weighs, and the Quality row. */
import { useEffect, useState } from 'react';
import { qualityPref } from '../app/camera';
import { CAP_BYTES } from '../store/clipNames';
import type { Clip, VideoQuality } from '../store/db';
import { library } from '../store/library';
import { CaretRight, VideoCamera } from '../ui/icons';
import { Tile } from '../ui/Tile';

export const mb = (bytes: number) => (bytes >= 999.5e6 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.max(bytes / 1e6, bytes ? 0.1 : 0).toFixed(bytes >= 1e8 ? 0 : 1)} MB`);

/** What the kept footage weighs, read from the clips themselves; null until they load. Pinned clips sit outside the
    cap, so `counted` (what the cap measures) leaves them out and `pinned` says them separately. */
export function useFootage(takes: number) {
  const [clips, setClips] = useState<Clip[] | null>(null);
  const [failed, setFailed] = useState(false);
  // `takes` changes with every keep, prune and delete, so the sizes follow the store without a subscription.
  useEffect(() => {
    let live = true;
    library.clips().then(
      (c) => live && setClips(c),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [takes]);
  const sum = (all: readonly Clip[], has: (c: Clip) => boolean) => all.reduce((n, c) => n + (has(c) ? c.video.size : 0), 0);
  const c = clips ?? [];
  const bytes = sum(c, () => true);
  const pinned = sum(c, (x) => !!x.kept);
  const songs = sum(c, (x) => !x.kept && x.lane === 'songs');
  return { failed, ready: !!clips, clips: c, bytes, pinned, counted: bytes - pinned, songs, count: c.length, technique: c.filter((x) => x.lane !== 'songs').length };
}

export type Footage = ReturnType<typeof useFootage>;

/** One lane of the usage bar. A lane holding anything keeps a few pixels, so a first small clip still shows. */
export const Lane = ({ bytes, className }: { bytes: number; className: string }) =>
  bytes > 0 && <span className={`min-w-1 ${className}`} style={{ width: `${(bytes / CAP_BYTES) * 100}%` }} />;

/** Quality as a settings row whose value is the platform's own picker, laid over the row so the whole row opens it. */
export function QualityRow({ fail }: { fail: (err: unknown) => void }) {
  const q = qualityPref.use();
  return (
    <label className="has-select press hover-fill relative flex min-h-13 w-full items-center gap-3 px-4">
      <Tile hue="rec"><VideoCamera size={19} weight="fill" /></Tile>
      <span className="min-w-0 flex-1 py-2.5 text-body leading-snug">Quality</span>
      <span className="num text-subhead text-label2">{q}</span>
      <CaretRight size={16} weight="bold" className="-me-1 shrink-0 text-label3-graphic" aria-hidden />
      <select aria-label="Quality" value={q} onChange={(e) => void qualityPref.set(e.target.value as VideoQuality).catch(fail)} className="absolute inset-0 size-full cursor-pointer opacity-0">
        <option value="720p">720p</option>
        <option value="1080p">1080p</option>
      </select>
    </label>
  );
}

