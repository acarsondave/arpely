import { dayOfKey } from '../store/model';
import { Button } from '../ui/Button';
import { Ear, Flame, HandPalm, Repeat, Target, Timer, Trophy, type Icon } from '../ui/icons';
import { CloseButton } from '../ui/overlays';
import { Overlay } from '../ui/parts';
import { SOURCES, type Award, type AwardId, type awardsView, type PointsDay, type Source } from './awards';
import { dayMonth, dayName } from './format';
import { Badge, NEXT_RUNG, TIER, TIER_NAME } from './medals';

/* The award sheets (points ledger, one award's detail) and the bits they share with the Awards page. */
export const SOURCE: Record<Source, { label: string; color: string; I: Icon }> = {
  heard: { label: 'Heard', color: 'var(--tint)', I: Ear },
  reps: { label: 'Reps', color: 'var(--lane-changes)', I: Repeat },
  timed: { label: 'Timed', color: 'var(--lane-rhythm)', I: Timer },
  bests: { label: 'Bests', color: 'var(--lane-chords)', I: Trophy },
  streak: { label: 'Streak', color: 'var(--lane-songs)', I: Flame },
  word: { label: 'Your word', color: 'var(--label3-graphic)', I: HandPalm },
};
/** How to earn each one, for the sheet of an award not yet earned. Hidden ones don't say. */
const HOW: Record<AwardId, string> = {
  first: 'Finish your first drill.',
  beat: 'Beat one of your own bests.',
  week: 'Play seven days in a row.',
  month: 'Play 20 days in one month.',
  fifty: 'Play on 50 days.',
  gate: 'Reach 30 changes a minute on a pair.',
  pairs: 'Reach 30 a minute on five pairs.',
  open: 'Play every open chord.',
  back: 'Come back after a week away.',
  hundred: 'Keep playing.',
  hour: 'Keep playing.',
};

const sourceLabel = (parts: Record<Source, number>) =>
  SOURCES.filter((k) => parts[k] > 0)
    .map((k) => `${SOURCE[k].label} ${parts[k]}`)
    .join(', ');

export type Mode = 'earned' | 'new' | 'next' | 'later';

/**
 * An award's medal: a guitar pick struck in its tier's metal (medals.tsx). In reach = the same medal unlit
 * with progress round the rim; later = unlit; hidden = "?". `size` is the box height.
 */
export function Medal({ a, size, state }: { a: Award; size: number; state: Mode }) {
  const look = state === 'next' ? 'progress' : state === 'later' ? (a.hidden ? 'hidden' : 'locked') : state;
  return <Badge id={a.id} state={look} size={Math.round(size / 1.12)} progress={a.have / a.need} />;
}

/** The points split by source as one stacked bar. */
export function SplitBar({ parts, className, quiet }: { parts: Record<Source, number>; className: string; quiet?: boolean }) {
  return (
    <span className={`flex gap-[2px] overflow-hidden rounded-full ${className}`} {...(quiet ? { 'aria-hidden': true } : { role: 'img', 'aria-label': sourceLabel(parts) })}>
      {SOURCES.filter((k) => parts[k] > 0).map((k) => (
        <span key={k} style={{ flex: parts[k], background: SOURCE[k].color }} />
      ))}
    </span>
  );
}

export function SourceIcon({ k, desk }: { k: Source; desk: boolean }) {
  const { I, color } = SOURCE[k];
  return (
    <span className={`grid shrink-0 place-items-center rounded-lg ${desk ? 'size-7' : 'size-8'}`} style={{ background: `color-mix(in oklab, ${color} 20%, transparent)`, color }}>
      <I size={desk ? 16 : 18} weight="fill" aria-hidden />
    </span>
  );
}

export type View = ReturnType<typeof awardsView>;
const LEDGER_DAYS = 30;

function DayRows({ days, desk }: { days: PointsDay[]; desk: boolean }) {
  return (
    <ul className={desk ? 'divide-y divide-sep/70' : 'overflow-hidden rounded-card bg-cell2/60 [&>*+*]:shadow-[0_-.5px_0_var(--sep)]'}>
      {days.slice(0, LEDGER_DAYS).map((d) => (
        <li key={d.date} className={`flex items-center gap-3 ${desk ? 'min-h-14 gap-4' : 'min-h-13 px-4'}`}>
          <span className="min-w-0 flex-1 truncate text-body">{dayName.format(dayOfKey(d.date))}</span>
          <SplitBar parts={d.parts} quiet className={`h-2 ${desk ? 'w-28' : 'w-20'}`} />
          <span className="num w-12 text-right text-callout font-semibold">+{d.total}</span>
        </li>
      ))}
    </ul>
  );
}

export function Ledger({ v, desk, open, onClose }: { v: View; desk: boolean; open: boolean; onClose: () => void }) {
  return (
    <Overlay open={open} desk="side" onClose={onClose} title={desk ? 'Points by day' : 'Points'}>
      {desk ? (
        <div className="px-6 pb-6">
          <DayRows days={v.days} desk />
        </div>
      ) : (
        <>
          <ul className="overflow-hidden rounded-card bg-cell2/60 [&>*+*]:shadow-[0_-.5px_0_var(--sep)]">
            {SOURCES.map((k) => (
              <li key={k} className="flex min-h-13 items-center gap-3 px-4">
                <SourceIcon k={k} desk={false} />
                <span className="flex-1 text-body">{SOURCE[k].label}</span>
                <span className="num text-callout font-semibold">{v.bySource[k]}</span>
              </li>
            ))}
          </ul>
          <h3 className="mb-1.5 mt-6 px-4 text-footnote font-semibold uppercase tracking-wide text-label2">By day</h3>
          <DayRows days={v.days} desk={false} />
        </>
      )}
    </Overlay>
  );
}

/** One award's sheet. New = the unlock moment, seen once: the medal swings in and a shine crosses it. */
export function AwardDetail({ a, mode, all, near, desk, open, onClose }: { a: Award; mode: Mode; all: Award[]; near: Award[]; desk: boolean; open: boolean; onClose: () => void }) {
  const inReach = (x: Award) => near.includes(x);
  const p = a.proof;
  const tier = TIER[a.id];
  const lit = mode === 'earned' || mode === 'new';
  const secret = a.hidden && !lit;
  // The rung above: earned, in reach or not yet. A hidden rung stays hidden.
  const upId = NEXT_RUNG[a.id];
  const rung = upId && all.find((x) => x.id === upId && (x.on || !x.hidden));
  const top = !upId && Object.values(NEXT_RUNG).includes(a.id);
  const title = secret ? 'Hidden award' : a.title;
  const size = desk ? (mode === 'new' ? 160 : 136) : mode === 'new' ? 148 : 124;
  return (
    <Overlay open={open} size="sm" bare onClose={onClose} title={title} footer={<Button className="flex-1" onClick={onClose}>{mode === 'new' ? 'Nice' : 'Done'}</Button>}>
      <div className="relative flex flex-col items-center px-4 pb-2 pt-4 text-center lg:px-8 lg:pt-8">
        <CloseButton onClick={onClose} className="absolute -right-2 top-0 lg:right-3 lg:top-3" />
        <span className="relative grid place-items-center px-6">
          {mode === 'new' && <span className={`aw-halo aw-halo-${tier}`} aria-hidden />}
          <Medal a={a} state={mode} size={size} />
        </span>
        {!secret && <div className={`mt-4 text-footnote font-semibold uppercase tracking-wide ${lit ? `aw-tier-${tier}` : 'text-label2'}`}>{mode === 'new' ? `New · ${TIER_NAME[tier]}` : TIER_NAME[tier]}</div>}
        <h2 className={`${secret ? 'mt-4' : 'mt-0.5'} text-title2 font-bold tracking-tight text-label`}>{title}</h2>
        {lit ? a.on && <div className="num mt-1 text-subhead text-label2">{dayMonth.format(dayOfKey(a.on))}</div> : <div className="mt-1 text-subhead text-label2">{HOW[a.id]}</div>}
        {lit && (p.chip || p.value !== undefined) && (
          <div className="mt-5 flex max-w-full items-center gap-3 rounded-card bg-cell2/70 px-5 py-3.5">
            {p.chip && <span className="truncate rounded-lg bg-cell px-2.5 py-1 text-callout font-bold">{p.chip}</span>}
            {p.value !== undefined && <span className="num text-title1 font-bold leading-none">{p.value}</span>}
            {p.target !== undefined && (
              <span className="flex items-center gap-1 text-footnote text-label2">
                <Target size={16} weight="bold" className="text-ok" aria-hidden />
                <span className="num">{p.target}</span>
                <span className="sr-only">is the gate</span>
              </span>
            )}
            {p.after && <span className="text-footnote text-label2">{p.after}</span>}
          </div>
        )}
        {mode === 'next' && (
          <div className="mt-5 w-full max-w-75 rounded-card bg-cell2/70 px-4 py-3.5 text-left">
            <div className="flex items-baseline justify-between gap-3">
              <span className="num min-w-0 truncate text-subhead text-label2">{a.near}</span>
              <span className="num shrink-0 text-callout font-bold">
                {a.have}
                <span className="text-label2">/{a.need}</span>
              </span>
            </div>
            {a.need <= 10 ? (
              <div className="mt-2.5 flex gap-1" aria-hidden>
                {Array.from({ length: a.need }, (_, i) => (
                  <span key={i} className={`h-1.5 flex-1 rounded-full ${i < a.have ? `aw-fill-${tier}` : 'bg-cell'}`} />
                ))}
              </div>
            ) : (
              <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-cell" aria-hidden>
                <span className={`block h-full origin-left rounded-full aw-fill-${tier}`} style={{ transform: `scaleX(${a.have / a.need})` }} />
              </div>
            )}
          </div>
        )}
        {lit && top && <div className="mt-5 text-footnote text-label2">Top of this ladder</div>}
        {lit && rung && (
          <div className="mt-5 flex w-full max-w-75 items-center gap-3 rounded-card bg-cell2/70 px-3.5 py-2.5 text-left">
            <Medal a={rung} state={rung.on ? 'earned' : inReach(rung) ? 'next' : 'later'} size={40} />
            <div className="min-w-0 flex-1">
              <div className="text-caption font-semibold uppercase tracking-wide text-label2">Next</div>
              <div className="truncate text-subhead font-semibold">{rung.title}</div>
            </div>
            {rung.on ? (
              <span className="shrink-0 text-subhead text-label2">Earned</span>
            ) : (
              <span className="num shrink-0 text-subhead font-bold">
                {rung.have}
                <span className="text-label2">/{rung.need}</span>
              </span>
            )}
          </div>
        )}
      </div>
    </Overlay>
  );
}
