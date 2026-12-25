/* Practice video's "When to film" card: the schedule, and on Weekly the days that film. */
import { schedulePref } from '../app/camera';
import type { FilmSchedule as Schedule } from '../store/db';
import { weekday } from '../store/filmSchedule';
import { VideoCamera } from '../ui/icons';
import { Seg } from '../ui/Seg';
import { ErrLine } from '../ui/ErrLine';

export const MODE_LABEL: Record<Schedule['mode'], string> = { weekly: 'Weekly', every: 'Every session', manual: 'Manual' };
const MODES = (['weekly', 'every', 'manual'] as const).map((value) => ({ value, label: MODE_LABEL[value] }));
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function FilmSchedule({ desk, fail }: { desk: boolean; fail: (err: unknown) => void }) {
  const s = schedulePref.use();
  const save = (next: Schedule) => void schedulePref.set(next).catch(fail);
  const today = weekday(new Date());
  // Video holds the page, inert and unseen, until the stored schedule is read, so a tap can't save the
  // Sunday default over it and the card paints in its stored shape.
  return (
    <div className={desk ? 'space-y-4 rounded-card bg-cell px-5 py-4' : 'rounded-card bg-cell p-4'}>
      <Seg label="When to film" options={MODES} value={s.mode} onChange={(mode) => save({ ...s, mode })} fit className={desk ? 'w-full' : 'mb-4'} />
      {s.mode === 'weekly' && (
        <>
          <div role="group" aria-label="Filming days" className="flex justify-between gap-1">
            {DAYS.map((d, i) => {
              const on = s.days[i] === true;
              return (
                <button
                  key={DAY_NAMES[i]}
                  type="button"
                  aria-pressed={on}
                  aria-label={DAY_NAMES[i]}
                  onClick={() => save({ ...s, days: s.days.map((x, j) => (j === i ? !x : x)) })}
                  className="day-cell press flex min-h-11 min-w-0 flex-1 flex-col items-center gap-1"
                >
                  <span className={`grid size-8 place-items-center rounded-full narrow:size-9 transition-colors duration-(--dur-fast) ${on ? 'bg-rec text-white' : 'bg-cell2 text-label3'}`}>
                    {on ? <VideoCamera size={17} weight="fill" aria-hidden /> : <span className="size-1.5 rounded-full bg-current" aria-hidden />}
                  </span>
                  <span className={`${desk ? 'text-footnote' : 'text-caption'} font-semibold ${i === today ? 'text-label' : 'text-label2'}`} aria-hidden>
                    {d}
                  </span>
                </button>
              );
            })}
          </div>
          {!s.days.includes(true) && <ErrLine className="mt-3">Choose at least one day</ErrLine>}
        </>
      )}
    </div>
  );
}
