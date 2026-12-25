import { useState } from 'react';
import { PencilSimple } from '../ui/icons';
import { clock, dateKey, dayOfKey, drillOf, type Task } from '../store/model';
import { KeyHint } from '../ui/Kbd';
import { useOverflows } from '../ui/overflows';
import type { History as Results } from './derive';
import { pictureOf, TaskPicture } from './TaskPicture';

const dateLine = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

/** The line under the name: the drill unless the name says it, the time unless the picture is the timer, the click, the group. */
export function metaOf(task: Task): string {
  const drill = drillOf(task.drill).label;
  const named = task.drill === 'none' || task.title.toLowerCase().includes(drill.toLowerCase());
  return [
    !named && drill,
    pictureOf(task) !== 'timer' && clock(task.seconds),
    task.tempo !== undefined && `${task.tempo}\u00a0bpm`,
    task.group && `Part of ${task.group}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * The inspector's look at one task: its name, a picture of what to play, the player's note, the last results.
 * Each fact has one place. Nothing here shrinks below its content, so a short window scrolls the pane.
 */
export function TaskPreview({ task, hist, onEdit }: { task: Task; hist: Results | null; onEdit: () => void }) {
  const meta = metaOf(task);
  return (
    <div className="flex min-h-full flex-col gap-4 px-6 pt-5 pb-6 short-desk:gap-3 short-desk:pt-3 short-desk:pb-4">
      <div className="flex shrink-0 items-start gap-3">
        <div className="min-w-0 flex-1 pt-1">
          <h2 className="text-title2 leading-tight font-bold tracking-tight wrap-anywhere">{task.title}</h2>
          {meta && <p className="num mt-1 text-subhead text-label2 wrap-anywhere">{meta}</p>}
        </div>
        <KeyHint label="Edit task" keys={['E']} side="left">
          <button type="button" onClick={onEdit} aria-label="Edit task" className="hover-fill -mr-2 grid size-11 place-items-center rounded-full text-label2">
            <PencilSimple size={20} aria-hidden />
          </button>
        </KeyHint>
      </div>
      <TaskPicture task={task} />
      {task.note && <Note key={task.note} text={task.note} short={pictureOf(task) !== 'timer'} />}
      {hist && <LastResults hist={hist} />}
    </div>
  );
}

/** The player's note. Over a picture it keeps to three lines (two in a short window), and More opens the rest in place. */
function Note({ text, short }: { text: string; short: boolean }) {
  const [open, setOpen] = useState(false);
  const [box, over] = useOverflows();
  if (!short) return <p className="shrink-0 text-body whitespace-pre-wrap wrap-anywhere">{text}</p>;
  return (
    <div className="shrink-0">
      <div ref={box} className={`text-callout whitespace-pre-wrap wrap-anywhere text-label2 ${open ? '' : 'line-clamp-3 short-desk:line-clamp-2'}`}>
        {text}
      </div>
      {(over || open) && (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="press -mt-2 -mb-3 flex min-h-11 items-center text-callout font-semibold text-tint-text">
          {open ? 'Less' : 'More'}
        </button>
      )}
    </div>
  );
}

/**
 * The last measured sessions, a column each, oldest first; one alone is a line, having nothing to compare with.
 * A percentage stands against 100, any other score against the best.
 */
function LastResults({ hist }: { hist: Results }) {
  const top = hist.unit.startsWith('%') ? 100 : Math.max(...hist.rows.map((r) => r.value), hist.best);
  const today = dateKey(new Date());
  const day = (key: string) => (key === today ? 'Today' : dateLine.format(dayOfKey(key)));
  const [only] = hist.rows;
  const single = hist.rows.length === 1 && only;
  const heading = single ? 'Last session' : `Last ${hist.rows.length} sessions`;
  return (
    <section className="shrink-0 rounded-card bg-cell px-5 py-4 card-edge short-desk:py-3" aria-label={`${heading}, ${hist.unit}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-subhead font-semibold">{heading}</h3>
        <span className="num text-footnote text-label2">{single ? day(single.date) : hist.unit}</span>
      </div>
      {single ? (
        <p className="num mt-1 text-title3 font-bold">
          {single.value} <span className="text-footnote font-normal text-label2">{hist.unit}</span>
        </p>
      ) : (
        <ol className="mt-3 grid auto-cols-fr grid-flow-col gap-2 short-desk:mt-2">
          {hist.rows.map((r, i) => {
            const last = i === hist.rows.length - 1;
            return (
              <li key={r.date} className="flex min-w-0 flex-col items-center">
                <span className={`num text-callout ${last ? 'font-bold' : 'text-label2'}`}>{r.value}</span>
                <span className="mt-1 flex h-12 w-full max-w-10 items-end short-desk:h-8" aria-hidden>
                  <span className={`block min-h-1 w-full rounded-md ${last ? 'bg-tint' : 'bg-[color-mix(in_oklab,var(--tint)_45%,var(--cell2))]'}`} style={{ height: `${(r.value / top) * 100}%` }} />
                </span>
                <span className={`mt-1.5 text-caption whitespace-nowrap ${last ? 'font-semibold' : 'text-label2'}`}>{day(r.date)}</span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
