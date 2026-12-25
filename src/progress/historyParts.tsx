import { dayOfKey } from '../store/model';
import { CaretDown, Minus, Plus, Timer, Trophy } from '../ui/icons';
import { DRILL_ICON } from '../ui/parts';
import { dayMonth, dayName } from './format';
import { clock, type HistoryDay, type HistoryResult, type HistoryWeek } from './history';
/** Days the list shows at first, and adds on each Earlier. */
export const PAGE = 7;
/** Above this many tasks the pips would crowd the row, so the day reads as a fraction instead. */
const MAX_PIPS = 7;

/** Day and month by part: engines differ on the separators and the month's spelling ("Sept"), so never split the string. */
const partsOf = (d: Date) => {
  const parts = dayMonth.formatToParts(d);
  const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return { day: pick('day'), month: pick('month') };
};

export function Weeks({ weeks, desk }: { weeks: HistoryWeek[]; desk: boolean }) {
  const max = Math.max(1, ...weeks.map((w) => w.minutes));
  return (
    <div
      className={`flex h-40 items-end ${desk ? 'gap-3' : 'gap-2'}`}
      role="img"
      aria-label={`Minutes per week, last ${weeks.length} weeks: ${weeks.map((w) => `week of ${dayMonth.format(dayOfKey(w.start))}: ${w.minutes}`).join(', ')}`}
    >
      {weeks.map((w) => {
        const { day, month } = partsOf(dayOfKey(w.start));
        return (
          <div key={w.start} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
            {/* The padding is the number's room, so a bar's height is a true share of what's left and none gets squeezed. */}
            <span className="flex min-h-0 w-full flex-1 flex-col items-center justify-end pt-6">
              <span className={`relative min-h-1 w-full shrink-0 rounded-lg ${desk ? 'max-w-12' : 'max-w-9'} ${w.now ? 'bg-tint' : 'bg-tint-soft'}`} style={{ height: `${(w.minutes / max) * 100}%` }}>
                <span className={`num absolute inset-x-0 bottom-full mb-1.5 text-center font-semibold ${desk ? 'text-footnote' : 'text-caption'} ${w.now ? 'text-tint-text' : 'text-label2'}`}>{w.minutes}</span>
              </span>
            </span>
            <span className={`num flex flex-col items-center leading-tight whitespace-nowrap text-label2 ${desk ? 'text-footnote' : 'text-caption'}`}>
              <span>{day}</span>
              <span className={w.month ? 'font-semibold' : 'invisible'} aria-hidden={!w.month}>
                {month}
              </span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function Pips({ done, of }: { done: number; of: number }) {
  // A day of free drills alone was out of no routine.
  if (of === 0) return null;
  if (of > MAX_PIPS) {
    return (
      <span className="num shrink-0 text-footnote font-semibold text-label2">
        {done}/{of}
      </span>
    );
  }
  return (
    <span className="flex shrink-0 gap-0.75" role="img" aria-label={`${done} of ${of} done`}>
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className={`h-3 w-1.5 rounded-full ${i < done ? 'bg-ok' : 'bg-cell2'}`} />
      ))}
    </span>
  );
}

export const Minutes = ({ m, desk }: { m: number; desk: boolean }) => (
  <span className={`num shrink-0 text-right text-callout font-semibold ${desk ? 'w-16' : 'w-14'}`}>
    {m}
    <span className="text-footnote font-medium text-label2"> min</span>
  </span>
);

/** The change against last time: up in green, down quietly, level as "=". */
function Delta({ r, desk }: { r: HistoryResult; desk: boolean }) {
  if (r.text === null) return <Timer size={desk ? 18 : 16} className="justify-self-end text-label2" aria-label="Timed, not measured" />;
  if (r.delta === null) return <span />;
  const d = r.delta;
  return (
    <span className={`num flex items-center justify-end gap-0.5 font-semibold ${desk ? 'text-subhead' : 'text-footnote'} ${d > 0 ? 'text-ok' : d < 0 ? 'text-label2' : 'text-label3'}`}>
      {d > 0 ? <Plus size={desk ? 12 : 11} weight="bold" aria-label="up" /> : d < 0 ? <Minus size={desk ? 12 : 11} weight="bold" aria-label="down" /> : null}
      {d === 0 ? '=' : Math.abs(d)}
    </span>
  );
}

function Result({ r, desk }: { r: HistoryResult; desk: boolean }) {
  const Icon = DRILL_ICON[r.drill];
  return (
    <li
      className={`grid items-center ${desk ? 'min-h-14 grid-cols-[--spacing(6)_minmax(0,1fr)_auto_--spacing(16)] gap-x-3.5' : 'min-h-12 grid-cols-[--spacing(4.5)_minmax(0,1fr)_auto_--spacing(11)] gap-x-3 px-3.5'}`}
    >
      <Icon size={desk ? 20 : 18} weight="bold" className="text-label2" aria-hidden />
      <span className="flex min-w-0 items-center gap-2">
        <span className={`truncate ${desk ? 'text-body' : 'text-subhead'}`}>{r.title}</span>
        {r.best && <Trophy size={desk ? 16 : 15} weight="fill" className="shrink-0 text-tint" aria-label="best" />}
      </span>
      <span className={`num font-semibold ${desk ? 'text-title3 font-bold' : 'text-callout'}`}>{r.text === null ? clock(r.seconds) : desk || r.value === null ? r.text : r.value}</span>
      <Delta r={r} desk={desk} />
    </li>
  );
}

/** Phone: a day row that opens its results in place. Rest days are shown so a gap reads as a gap, and can't open. */
export function DayRow({ d, open, onToggle }: { d: HistoryDay; open: boolean; onToggle: () => void }) {
  const rest = d.results.length === 0;
  const results = `results-${d.date}`;
  return (
    <li className="scroll-mb-40">
      <button
        type="button"
        data-day={d.date}
        aria-expanded={rest ? undefined : open}
        aria-controls={open ? results : undefined}
        disabled={rest}
        onClick={onToggle}
        className={`press flex min-h-14 w-full items-center gap-3 px-1 text-left max-[24.375rem]:gap-1.5 ${rest ? 'text-label2' : ''}`}
      >
        {/* Under 390 the gaps tighten and under 360 the pips become a count, so the longest date fits; clipping is the last resort. */}
        <span className={`min-w-0 flex-1 truncate text-body ${d.today ? 'font-semibold' : ''}`}>{dayName.format(dayOfKey(d.date))}</span>
        {rest ? (
          <span className="text-footnote">Rest</span>
        ) : (
          <>
            {d.best && <Trophy size={17} weight="fill" className="shrink-0 text-tint" aria-label="New best" />}
            <span className="contents max-narrow:hidden">
              <Pips done={d.done} of={d.of} />
            </span>
            {d.of > 0 && (
              <span className="num hidden shrink-0 text-footnote font-semibold text-label2 max-narrow:inline" role="img" aria-label={`${d.done} of ${d.of} done`}>
                {d.done}/{d.of}
              </span>
            )}
            <Minutes m={d.minutes} desk={false} />
            <CaretDown size={16} weight="bold" className={`shrink-0 text-label3 transition-transform duration-(--dur-base) ${open ? 'rotate-180' : ''}`} aria-hidden />
          </>
        )}
      </button>
      {open && (
        <ul id={results} className="fade-in mb-2 overflow-hidden rounded-2xl bg-cell2/60 [&>*+*]:hair-above">
          {d.results.map((r) => (
            <Result key={r.id} r={r} desk={false} />
          ))}
        </ul>
      )}
    </li>
  );
}

/** Desktop: the selected day's results beside the list. */
export function DayDetail({ d }: { d: HistoryDay }) {
  return (
    <section aria-label={dayName.format(dayOfKey(d.date))} className="col-span-3 rounded-card bg-cell p-6 card-edge xl:col-span-7">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-title1 font-bold tracking-tight">{dayName.format(dayOfKey(d.date))}</h2>
          <div className="mt-2">
            <Pips done={d.done} of={d.of} />
          </div>
        </div>
        {d.best && (
          <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-tint/14 px-3 py-1.5 text-subhead font-semibold text-tint-text">
            <Trophy size={17} weight="fill" aria-hidden />
            New best
          </span>
        )}
        <span className="num shrink-0 text-large leading-none font-bold tracking-tight">
          {d.minutes}
          <span className="text-subhead font-semibold text-label2"> min</span>
        </span>
      </div>
      <ul className="mt-5 divide-y divide-sep/70">
        {d.results.map((r) => (
          <Result key={r.id} r={r} desk />
        ))}
      </ul>
    </section>
  );
}

export const Earlier = ({ desk, onClick }: { desk: boolean; onClick: () => void }) => (
  <button type="button" onClick={onClick} className={`flex h-11 w-full items-center justify-center rounded-full text-subhead font-semibold text-tint-text ${desk ? 'hover-fill mt-1' : 'press mt-2'}`}>
    Earlier
  </button>
);
