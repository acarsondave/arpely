import { useState } from 'react';
import NumberFlow from '@number-flow/react';
import { APP_PATHS } from '../app/paths';
import { navigate } from '../app/router';
import { useLibrary, type LibraryState } from '../store/library';
import { dayOfKey, type Lane } from '../store/model';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { ArrowsLeftRight, CalendarBlank, CheckCircle, Circle, Clock, Flame, Lock, MapPin, Timer, Trophy } from '../ui/icons';
import { motionTiming, useDesktop } from '../ui/media';
import { HEAT_WEEKS, LANES, progressView, type ProgressView } from './derive';
import { dayMonth } from './format';
import { Panel } from './Panel';
import { Recordings } from './Recordings';
import { Stat } from './Stat';

const LANE_LABEL: Record<Lane, string> = { picking: 'Picking', chords: 'Chords', changes: 'Changes', rhythm: 'Rhythm', theory: 'Theory', songs: 'Songs' };
const laneVar = (l: Lane) => `var(--lane-${l})`;
/** Opacity of the tint per heatmap shade; 0 draws the empty cell. */
const ALPHA = [0, 0.28, 0.5, 0.75, 1];

const monthShort = new Intl.DateTimeFormat('en-US', { month: 'short' });
const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'short' });
const dayLetter = new Intl.DateTimeFormat('en-GB', { weekday: 'narrow' });

/** Seconds as the stat tiles read them: the big number and its unit ("38" "h 12 min"). */
function duration(seconds: number): [string, string] {
  const mins = Math.round(seconds / 60);
  return mins < 60 ? [String(mins), 'min'] : [String(Math.floor(mins / 60)), `h ${mins % 60} min`];
}

const minutes = (lanes: Record<Lane, number>) => Math.round(Object.values(lanes).reduce((a, b) => a + b, 0) / 60);

/** The first practised day, for the title's subtitle. */
export function ProgressSub() {
  const s = useLibrary();
  const since = progressView(s, new Date()).since;
  return since ? `Since ${dayMonth.format(dayOfKey(since))}` : null;
}

/** `fluid` stretches the line to its column, with the dots drawn over it so they stay round; `shrink` scales the
 *  whole spark down on a phone too narrow for `w`. */
function Spark({ data, w, h = 32, fluid, shrink, clean = [] }: { data: number[]; /** Clean reps of each run, drawn as a second line inside the total. */ clean?: (number | null)[]; w: number; h?: number; fluid?: boolean; shrink?: boolean }) {
  if (data.length < 2) return <span className="block" style={{ height: h }} />;
  const lo = Math.min(...data, ...clean.filter((v) => v !== null)) - 2;
  const hi = Math.max(...data) + 1;
  const x = (i: number) => (i * (w - 6)) / (data.length - 1) + 3;
  const y = (v: number) => h - 4 - ((v - lo) / (hi - lo)) * (h - 8);
  const top = data.indexOf(Math.max(...data));
  const last = data.length - 1;
  const dots = [
    { i: top, r: 3.2, fill: 'var(--tint)' },
    { i: last, r: 2.3, fill: 'var(--label2)' },
  ];
  // Runs from before grades were kept have no clean point, so the clean line starts at the first graded run.
  const graded = clean.flatMap((v, i) => (v === null ? [] : [`${x(i)},${y(v)}`]));
  const stroke = (points: string[], color: string) => <polyline points={points.join(' ')} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />;
  const total = data.map((v, i) => `${x(i)},${y(v)}`);
  const line = (
    <>
      {graded.length > 1 && <polygon points={[...total.filter((_, i) => clean[i] != null), ...graded.toReversed()].join(' ')} fill="var(--color-tint-soft)" opacity="0.35" />}
      {stroke(total, graded.length ? 'var(--tint-total)' : 'var(--tint)')}
      {graded.length > 1 && stroke(graded, 'var(--tint)')}
    </>
  );
  if (!fluid) {
    return (
      <svg width={shrink ? '100%' : w} height={shrink ? undefined : h} viewBox={`0 0 ${w} ${h}`} aria-hidden className="block" style={shrink ? { maxWidth: w } : undefined}>
        {line}
        {dots.map((d) => (
          <circle key={d.r} cx={x(d.i)} cy={y(data[d.i] ?? 0)} r={d.r} fill={d.fill} />
        ))}
      </svg>
    );
  }
  return (
    <div className="relative" style={{ height: h }} aria-hidden>
      <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="block">
        {line}
      </svg>
      {dots.map((d) => (
        <span
          key={d.r}
          className="absolute -translate-1/2 rounded-full"
          style={{ left: `${(x(d.i) / w) * 100}%`, top: y(data[d.i] ?? 0), width: d.r * 2, height: d.r * 2, background: d.fill }}
        />
      ))}
    </div>
  );
}

function Heat({ v, desk }: { v: ProgressView; desk: boolean }) {
  const plural = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
  const label = `Practice heatmap: ${plural(v.heatDays.practised)} in the last ${HEAT_WEEKS} weeks, longest run ${plural(v.best)}`;
  const cells = (
    <div
      className={`grid grid-flow-col ${desk ? 'gap-[5px]' : 'gap-[4px]'}`}
      style={{ gridTemplateColumns: `repeat(${HEAT_WEEKS}, minmax(0, 1fr))`, gridTemplateRows: 'repeat(7, minmax(0, 1fr))' }}
      role="img"
      aria-label={label}
    >
      {v.heat.map((shade, i) =>
        shade === null ? (
          <span key={i} className="aspect-square" />
        ) : (
          <span key={i} className="aspect-square rounded-micro" style={shade ? { background: 'var(--tint)', opacity: ALPHA[shade] } : { background: 'var(--cell2)' }} />
        ),
      )}
    </div>
  );
  if (!desk) return cells;
  return (
    <div className="flex gap-3">
      <div className="grid shrink-0 pt-7 text-footnote text-label2" style={{ gridTemplateRows: 'repeat(7, 1fr)' }} aria-hidden>
        {['M', '', 'W', '', 'F', '', 'S'].map((d, i) => (
          <span key={i} className="flex items-center leading-none">
            {d}
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <div className="relative mb-2 h-5 text-footnote text-label2" aria-hidden>
          {v.months.map((m) => (
            <span key={m.date} className="absolute" style={{ left: `${(m.col / HEAT_WEEKS) * 100}%` }}>
              {monthShort.format(dayOfKey(m.date))}
            </span>
          ))}
        </div>
        {cells}
      </div>
    </div>
  );
}

function Week({ v, desk }: { v: ProgressView; desk: boolean }) {
  const totals = Object.fromEntries(LANES.map((l) => [l, Math.round(v.week.reduce((a, d) => a + (d.lanes?.[l] ?? 0), 0) / 60)])) as Record<Lane, number>;
  // Forty minutes fills the chart, as in the design; a longer day raises the ceiling instead of clipping.
  const max = Math.max(40, ...v.week.map((d) => (d.lanes ? minutes(d.lanes) : 0)));
  // Every bar shares the week's tallest lane floor, so a short many-lane day can't stand over a longer one-lane day.
  const floor = Math.max(2, ...v.week.map((d) => LANES.filter((l) => (d.lanes?.[l] ?? 0) > 0).length));
  const bar = desk ? 'max-w-11' : 'max-w-9';
  return (
    <div className={desk ? 'flex h-full flex-col' : ''}>
      <div className={`flex items-end ${desk ? 'min-h-40 flex-1 gap-3' : 'h-36 gap-2'}`}>
        {v.week.map((d) => {
          const lanes = d.lanes;
          const seconds = lanes ? LANES.reduce((a, l) => a + lanes[l], 0) : 0;
          const used = lanes ? LANES.filter((l) => lanes[l] > 0) : [];
          return (
            <div key={d.date} className="flex h-full flex-1 flex-col items-center gap-1.5">
              {/* Bars scale against this plot alone, so the label over a full bar never squeezes it. */}
              <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-end pt-6">
                {lanes && seconds > 0 ? (
                  <div className={`relative w-full ${bar}`} style={{ height: `${(seconds / 60 / max) * 100}%`, minHeight: `calc(${floor} * var(--spacing) / 2)` }}>
                    <span className="num absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2 text-footnote font-semibold text-label2">
                      {Math.max(1, Math.round(seconds / 60))}
                    </span>
                    <div className="flex h-full flex-col-reverse gap-0.5 overflow-hidden rounded-lg">
                      {/* A short day still shows every lane it used: each segment keeps a sliver. */}
                      {used.map((l) => (
                        <span key={l} className="min-h-0.5" style={{ flex: lanes[l], background: laneVar(l) }} />
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className={`w-full ${bar} h-1.5 rounded-lg bg-cell2/70`} />
                )}
              </div>
              <span className="text-footnote font-medium text-label2">{dayLetter.format(dayOfKey(d.date))}</span>
            </div>
          );
        })}
      </div>
      <div className={`mt-4 ${desk ? 'grid grid-cols-3 gap-x-4 gap-y-1.5' : 'flex flex-wrap gap-x-4 gap-y-1.5'}`}>
        {LANES.map((l) => (
          <span key={l} className="flex items-center gap-1.5 text-footnote text-label2">
            <i className="size-2.5 shrink-0 rounded-micro" style={{ background: laneVar(l) }} />
            <span className={desk ? 'truncate' : ''}>{LANE_LABEL[l]}</span>
            <b className={`num font-semibold text-label ${desk ? 'ml-auto' : ''}`}>{totals[l]}</b>
          </span>
        ))}
      </div>
    </div>
  );
}

const bestDate = (date: string | null) => date && <span className="num block text-footnote text-label2">{weekday.format(dayOfKey(date))}</span>;

function Changes({ v, desk }: { v: ProgressView; desk: boolean }) {
  if (v.changes.length === 0 && v.oldChanges.length === 0) return <EmptyState tile icon={<ArrowsLeftRight size={20} />} title="No changes counted yet" />;
  const row = desk ? 'grid grid-cols-[--spacing(18)_minmax(0,1fr)_--spacing(16)] items-center gap-x-4' : 'flex items-center gap-3';
  return (
    <div>
      {desk && (
        <div className={`${row} pb-1 text-footnote text-label2`} aria-hidden>
          <span />
          <span className="flex justify-between">
            <span>last 10</span>
            <span>now</span>
          </span>
          <span className="flex items-center justify-end gap-1">
            <Trophy size={13} weight="fill" className="text-tint" />
            best
          </span>
        </div>
      )}
      <div className="divide-y divide-sep/60">
        {v.changes.map((b, i) => (
          <div key={b.pair} className={`${row} py-3 ${desk ? '' : 'first:pt-0'}`}>
            <span className={`rounded-face text-title3 font-bold whitespace-nowrap ${desk ? '' : 'min-w-17 shrink-0'}`}>{b.pair}</span>
            {desk ? (
              <Spark data={b.series} clean={b.clean} w={240} h={36} fluid />
            ) : (
              <div className="min-w-0 flex-1">
                <Spark data={b.series} clean={b.clean} w={104} shrink />
                {i === 0 && (
                  <div className="num mt-1 flex w-full max-w-26 justify-between text-caption text-label2">
                    <span>last 10</span>
                    <span>now</span>
                  </div>
                )}
              </div>
            )}
            <span className="text-right leading-tight">
              <span className="num block text-title1 leading-none font-bold">{b.best}</span>
              {bestDate(b.bestOn)}
              {b.bestClean !== null && <span className={`num mt-0.5 block whitespace-nowrap ${desk ? 'text-footnote' : 'text-caption'} text-label2`}>{b.bestClean} clean</span>}
            </span>
          </div>
        ))}
        {v.oldChanges.map((b) => (
          <div key={b.pair} className={desk ? `${row} py-2.5 text-label2` : 'flex items-center justify-between py-2.5 text-label2 last:pb-0'}>
            <span className={`rounded-face text-subhead font-semibold whitespace-nowrap ${desk ? '' : 'min-w-17 shrink-0'}`}>{b.pair}</span>
            <span className={`truncate text-footnote ${desk ? '' : 'flex-1'}`}>{b.routine}</span>
            <span className="num text-right text-body font-semibold text-label">{b.best}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Journey({ v, desk }: { v: ProgressView; desk: boolean }) {
  const icon = desk ? 22 : 24;
  // Unplaced, every module reads locked: the one way forward is saying where you are, on the Journey tab.
  const unset = v.journey.every((m) => m.state === 'locked');
  return (
    <>
      {unset && (
        <Button kind="tonal" size={desk ? 'desk' : 'md'} className="mb-3 w-full" onClick={() => navigate(`${APP_PATHS.progress}?view=journey`, { replace: true, state: { pickModule: true } })}>
          <MapPin size={18} weight="fill" aria-hidden />Pick where you are
        </Button>
      )}
      <ol className="space-y-0.5">
        {v.journey.map((m) => (
          <li
            key={m.n}
            aria-current={m.state === 'now' ? 'step' : undefined}
            className={`flex items-center gap-3 rounded-xl px-2 py-2 ${m.state === 'now' ? 'bg-tint-bg' : ''}`}
          >
            <span className="grid size-7 shrink-0 place-items-center">
              {m.state === 'done' ? (
                <CheckCircle size={icon} weight="fill" className="text-ok" role="img" aria-label="done" />
              ) : m.state === 'now' ? (
                <Circle size={icon} weight="bold" className="text-tint" role="img" aria-label="current" />
              ) : (
                <Lock size={desk ? 18 : 20} weight="fill" className="text-label3" role="img" aria-label="locked" />
              )}
            </span>
            <span className={`line-clamp-2 min-w-0 flex-1 text-callout leading-tight ${m.state === 'locked' ? 'text-label3' : m.state === 'now' ? 'font-semibold' : ''}`}>
              Module {m.n} · {m.title}
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}

export function Overview({ s }: { s: LibraryState }) {
  const desk = useDesktop();
  // NumberFlow takes its timing as JS; it turns itself off under reduced motion.
  const [timing] = useState(() => motionTiming('--dur-enter'));
  const v = progressView(s, new Date());
  const [allN, allU] = duration(v.seconds.all);
  const [monthN, monthU] = duration(v.seconds.month);
  const monthName = monthShort.format(new Date());

  // -my-2 cancels NumberFlow's fade mask (8px above and below at this size), so the streak sits level with the plain figures.
  const stats = (
    <>
      <Stat desk={desk} accent icon={<Flame size={24} weight="fill" />} value={<NumberFlow className="-my-2" value={v.streak} transformTiming={timing} spinTiming={timing} />} unit={v.streak === 1 ? 'day' : 'days'} label={`Streak · best ${v.best}`} />
      <Stat desk={desk} icon={<Clock size={desk ? 22 : 24} weight="fill" />} value={allN} unit={allU} label="All time" />
      <Stat desk={desk} icon={<CalendarBlank size={desk ? 22 : 24} weight="fill" />} value={monthN} unit={monthU} label={`This month · ${monthName}`} />
      <Stat desk={desk} icon={<Timer size={desk ? 22 : 24} weight="fill" />} value={String(v.average)} unit="min/day" label="Average" />
    </>
  );
  const days = v.heatDays.of === 1 ? '1 day' : `${v.heatDays.practised} of the last ${v.heatDays.of} days`;
  const changesHint = (
    <span className="inline-flex items-center gap-1">
      <Trophy size={13} weight="fill" className="text-tint" aria-hidden />
      best
    </span>
  );

  if (desk) {
    return (
      <div className="grid grid-cols-6 gap-4 xl:grid-cols-12">
        {stats}
        <Panel desk className="col-span-6 xl:col-span-7" title="Practice days" hint={days}>
          <Heat v={v} desk />
        </Panel>
        <Panel desk className="col-span-6 flex flex-col xl:col-span-5" title="By lane" hint="Last 7 days · minutes">
          <Week v={v} desk />
        </Panel>
        <Panel desk className="col-span-6 flex flex-col xl:col-span-5" title="One-Minute Changes">
          <Changes v={v} desk />
        </Panel>
        <Panel desk className="col-span-3 xl:col-span-4" title="Journey" hint="Grade 1">
          <Journey v={v} desk />
        </Panel>
        <Recordings takes={s.footageTakes} className="col-span-3" />
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">{stats}</div>
      <Panel desk={false} title="Practice days" hint={days}>
        <Heat v={v} desk={false} />
      </Panel>
      <Panel desk={false} title="One-Minute Changes" hint={changesHint}>
        <Changes v={v} desk={false} />
      </Panel>
      <Panel desk={false} title="By lane" hint="Last 7 days · minutes">
        <Week v={v} desk={false} />
      </Panel>
      <Panel desk={false} title="Journey" hint="Grade 1">
        <Journey v={v} desk={false} />
      </Panel>
    </div>
  );
}
