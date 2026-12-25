import { useEffect, useMemo, useRef, useState } from 'react';
import { useDayKey } from '../app/day';
import type { LibraryState } from '../store/library';
import { Trophy } from '../ui/icons';
import { useDesktop } from '../ui/media';
import { historyView } from './history';
import { dayOfKey } from '../store/model';
import { dayMonth, dayName } from './format';
import { DayDetail, DayRow, Earlier, Minutes, PAGE, Pips, Weeks } from './historyParts';
import { Panel } from './Panel';

const LIST = 'list';
export function History({ s }: { s: LibraryState }) {
  const desk = useDesktop();
  const day = useDayKey();
  const v = useMemo(() => historyView(s, dayOfKey(day)), [s, day]);
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const days = v.days.slice(0, shown);
  const list = useRef<HTMLUListElement>(null);
  const focusDay = useRef<string | null>(null);
  const more = shown < v.days.length;
  const loadMore = () => {
    // The button stays put as rows appear above it, so a keyboard or screen reader user would hear nothing: move to the first new day they can open (or the list, when the last page has none and the button goes).
    focusDay.current = v.days.slice(shown, shown + PAGE).find((d) => d.results.length > 0)?.date ?? (shown + PAGE >= v.days.length ? LIST : null);
    setShown((n) => n + PAGE);
  };
  useEffect(() => {
    const row = focusDay.current === LIST ? list.current : focusDay.current ? list.current?.querySelector<HTMLElement>(`[data-day="${focusDay.current}"]`) : null;
    // The new row lands where the button was, so it's usually in view: focus without the browser's jump, scroll only if it isn't.
    row?.focus({ preventScroll: true });
    if (focusDay.current !== LIST) row?.scrollIntoView({ block: 'nearest' });
    focusDay.current = null;
  }, [shown]);
  const oldest = days.at(-1);
  const hint = oldest ? `From ${dayMonth.format(dayOfKey(oldest.date))}` : undefined;

  if (!desk) {
    return (
      <div className="space-y-4">
        <Panel desk={false} title="Weeks" hint="min / week">
          <Weeks weeks={v.weeks} desk={false} />
        </Panel>
        <Panel desk={false} title="Days" hint={hint}>
          <ul ref={list} tabIndex={-1} aria-label="Days" className="outline-none [&>*+*]:hair-above">
            {days.map((d) => (
              <DayRow key={d.date} d={d} open={open === d.date} onToggle={() => setOpen(open === d.date ? null : d.date)} />
            ))}
          </ul>
          {more && <Earlier desk={false} onClick={loadMore} />}
        </Panel>
      </div>
    );
  }

  const selected = v.days.find((d) => d.date === picked && d.results.length > 0) ?? v.days.find((d) => d.results.length > 0);
  return (
    <div className="grid grid-cols-6 items-stretch gap-4 xl:grid-cols-12">
      <Panel desk className="col-span-6 xl:col-span-12" title="Weeks" hint="min / week">
        <Weeks weeks={v.weeks} desk />
      </Panel>
      <Panel desk className="col-span-3 xl:col-span-5" title="Days" hint={hint}>
        <ul ref={list} tabIndex={-1} className="-mx-2 outline-none" aria-label="Days">
          {days.map((d) => {
            const rest = d.results.length === 0;
            const on = d.date === selected?.date;
            return (
              <li key={d.date}>
                <button
                  type="button"
                  data-day={d.date}
                  disabled={rest}
                  aria-pressed={on}
                  onClick={() => setPicked(d.date)}
                  className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left ${on ? 'is-selected' : rest ? 'text-label2' : 'hover-fill'}`}
                >
                  <span className={`min-w-0 flex-1 truncate text-body ${on || d.today ? 'font-semibold' : ''}`}>{dayName.format(dayOfKey(d.date))}</span>
                  {rest ? (
                    <span className="text-footnote">Rest</span>
                  ) : (
                    <>
                      {d.best && <Trophy size={17} weight="fill" className="shrink-0 text-tint" aria-label="New best" />}
                      <Pips done={d.done} of={d.of} />
                      <Minutes m={d.minutes} desk />
                    </>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
        {more && <Earlier desk onClick={loadMore} />}
      </Panel>
      {selected && <DayDetail key={selected.date} d={selected} />}
    </div>
  );
}
