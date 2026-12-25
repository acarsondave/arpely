import { CaretRight, Clock } from '../ui/icons';
import { InfoTip } from '../ui/InfoTip';
import type { UserSong } from '../store/db';
import { toSong } from '../plan/savedSongs';
import { timingPath } from './search';
import { timedCount, timingFor, useTimings } from './timings';

/** The editor's way into tapping the song's sections, with how many are done. */
export function TimingRow({ saved, leave, desk }: { saved: UserSong | undefined; leave: (to: string) => void; desk: boolean }) {
  const timings = useTimings();
  // Taps for an older shape of the chart no longer fit; the song plays untimed, so the row says so.
  const t = saved && timingFor(timings.byId, toSong(saved));
  const slots = saved ? saved.sections.length + 1 : 0;
  const done = t ? timedCount(t) : 0;
  const body = (
    <>
      <Clock size={20} className="text-label2" aria-hidden />
      <span className="flex-1 text-body">Timing</span>
      {saved && (
        <span className="num text-subhead text-label2">
          {done ? `${done}/${slots}` : 'Not timed'}
        </span>
      )}
    </>
  );
  if (!saved) {
    return (
      <div className="flex min-h-12 w-full items-center gap-3 px-4">
        <span className="flex flex-1 items-center gap-3 opacity-45">{body}</span>
        <InfoTip text="Write the chart first, then tap the sections against the record." label="About timing" />
        <CaretRight size={16} weight="bold" className="text-label3 opacity-45" aria-hidden />
      </div>
    );
  }
  return (
    <button type="button" onClick={() => leave(timingPath(saved.id))} className={`press flex min-h-12 w-full items-center gap-3 px-4 text-left ${desk ? 'hover-fill' : ''}`}>
      {body}
      <CaretRight size={16} weight="bold" className="text-label3" aria-hidden />
    </button>
  );
}
