import { useMemo, useState } from 'react';
import './awards.css';
import NumberFlow from '@number-flow/react';
import type { LibraryState } from '../store/library';
import { dayOfKey } from '../store/model';
import { ListBullets } from '../ui/icons';
import { InfoTip } from '../ui/InfoTip';
import { KeyHint } from '../ui/Kbd';
import { motionTiming, useDesktop } from '../ui/media';
import { Ring } from '../ui/Ring';
import { awardsView, levelStart, SOURCES, type Award, type AwardId } from './awards';
import { AwardDetail, Ledger, Medal, SOURCE, SourceIcon, SplitBar, type Mode, type View } from './awardSheets';
import { dayMonth } from './format';
import { Badge, TIER } from './medals';
import { Panel } from './Panel';
import { deviceStore, readSeen, saveSeen } from './seen';

const PTS_TIP = 'Points come only from drills the app heard or timed, your bests and your streak. Ticks on your word count least.';

function Level({ v, desk, onLedger }: { v: View; desk: boolean; onLedger: () => void }) {
  // NumberFlow takes its timing as JS; it turns itself off under reduced motion.
  const [timing] = useState(() => motionTiming('--dur-enter'));
  const empty = v.points === 0;
  const ledger = (
    <KeyHint label="Points by day">
      <button type="button" onClick={onLedger} aria-label="Points by day" className="press hover-fill -my-1.5 grid size-11 place-items-center rounded-full text-tint-text">
        <ListBullets size={20} weight="bold" aria-hidden />
      </button>
    </KeyHint>
  );
  const body = (
    <>
      <div className="flex items-center gap-5 lg:gap-6">
        <Ring size={desk ? 136 : 116} stroke={9} value={empty ? 0 : v.into / v.span}>
          {empty ? (
            <span role="img" aria-label="No points yet" className="grid place-items-center">
              <Badge id="first" state="locked" size={desk ? 56 : 48} />
            </span>
          ) : (
            <div className="text-center">
              <div className="num text-[length:--spacing(11)] font-bold leading-none tracking-tight lg:text-[length:--spacing(12)]">
                <NumberFlow value={v.level} transformTiming={timing} spinTiming={timing} />
              </div>
              <div className="mt-0.5 text-caption font-semibold uppercase tracking-wide text-label2 lg:mt-1 lg:text-footnote">Level</div>
            </div>
          )}
        </Ring>
        {/* Ring + 4-digit total + tip don't fit a 320 card on one row: the tip wraps under the total instead of pushing past the edge. */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5">
            <span className="num text-large font-bold leading-none tracking-tight">
              <NumberFlow value={v.points} transformTiming={timing} spinTiming={timing} />
            </span>
            <span className="text-subhead font-semibold text-label2">pts</span>
            <InfoTip text={PTS_TIP} label="About points" />
          </div>
          {desk ? (
            <div className="num mt-2 text-subhead text-label2">
              {empty ? `${levelStart(1)} pts to Level 1` : `${v.into} / ${v.span} → Level ${v.level + 1}`}
            </div>
          ) : empty ? (
            <>
              <div className="mt-3 h-2.5 rounded-full bg-cell2" aria-hidden />
              <div className="num mt-2 flex items-center justify-between text-footnote text-label2">
                <span>Level 1</span>
                <span>{levelStart(1)} pts</span>
              </div>
            </>
          ) : (
            // The phone card has no header to hold the ledger button, so the bar itself opens it.
            <button type="button" onClick={onLedger} aria-haspopup="dialog" aria-label={`Points by day: ${v.into} of ${v.span} to Level ${v.level + 1}`} className="press -mx-1 -mb-1 block min-h-11 w-[calc(100%+--spacing(2))] rounded-lg px-1 pb-1 text-left">
              <SplitBar parts={v.bySource} className="mt-3 h-2.5" />
              <span className="num mt-2 flex items-center justify-between text-footnote text-label2" aria-hidden>
                <span>{`${v.into} / ${v.span}`}</span>
                <span>Level {v.level + 1}</span>
              </span>
            </button>
          )}
        </div>
      </div>
      {/* Desktop has room for the split the phone keeps in its ledger sheet. */}
      {desk && !empty && (
        <>
          <SplitBar parts={v.bySource} className="mt-5 h-2.5" />
          <ul className="mt-4 grid grid-cols-2 gap-x-5 gap-y-2 2xl:grid-cols-3" aria-label="Points by source">
            {SOURCES.map((k) => (
              <li key={k} className="flex min-h-8 items-center gap-2.5">
                <SourceIcon k={k} desk />
                <span className="min-w-0 flex-1 truncate text-subhead">{SOURCE[k].label}</span>
                <span className="num text-subhead font-semibold">{v.bySource[k]}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
  if (desk) {
    return (
      <Panel desk title="Level" hint={empty ? undefined : ledger} className="col-span-3 xl:col-span-5">
        {body}
      </Panel>
    );
  }
  // The phone card is the screen's lead: the ring says Level, so it carries no header.
  return (
    <section aria-label="Level" className="rounded-panel bg-cell p-5 card-edge">
      {body}
    </section>
  );
}

function InReach({ v, desk, onOpen }: { v: View; desk: boolean; onOpen: (a: Award) => void }) {
  const count = (a: Award) => (
    <span className="num shrink-0 text-callout font-bold">
      {a.have}
      <span className="text-label2">/{a.need}</span>
    </span>
  );
  if (!desk) {
    return (
      <Panel desk={false} title="In reach">
        <ul className="space-y-3">
          {v.inReach.map((a) => (
            <li key={a.id}>
              <button type="button" onClick={() => onOpen(a)} className="press flex min-h-11 w-full items-center gap-3.5 rounded-2xl text-left">
                <Medal a={a} state="next" size={56} />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-body font-semibold leading-tight">{a.title}</span>
                  {a.near && <span className="num mt-0.5 line-clamp-2 text-footnote text-label2">{a.near}</span>}
                </span>
                {count(a)}
              </button>
            </li>
          ))}
        </ul>
      </Panel>
    );
  }
  return (
    <Panel desk title="In reach" className="col-span-3 flex flex-col xl:col-span-7">
      <ul className="flex flex-1 flex-col justify-around divide-y divide-sep/70">
        {v.inReach.map((a) => (
          <li key={a.id} className="flex flex-1">
            <button type="button" onClick={() => onOpen(a)} className="press hover-fill -mx-3 flex flex-1 items-center gap-5 rounded-2xl px-3 py-4 text-left">
              <Medal a={a} state="next" size={76} />
              <span className="min-w-0 max-w-140 flex-1">
                <span className="flex items-baseline gap-3">
                  <span className="line-clamp-2 min-w-0 flex-1 text-body leading-tight font-semibold">{a.title}</span>
                  {count(a)}
                </span>
                {a.near && <span className="num mt-0.5 line-clamp-2 text-subhead text-label2">{a.near}</span>}
                {/* One segment per step up to ten; past that the bar is a plain fill. */}
                {a.need <= 10 ? (
                  <span className="mt-2.5 flex gap-1" aria-hidden>
                    {Array.from({ length: a.need }, (_, i) => (
                      <span key={i} className={`h-1.5 flex-1 rounded-full ${i < a.have ? `aw-fill-${TIER[a.id]}` : 'bg-cell2'}`} />
                    ))}
                  </span>
                ) : (
                  <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-cell2" aria-hidden>
                    <span className={`block h-full origin-left rounded-full aw-fill-${TIER[a.id]}`} style={{ transform: `scaleX(${a.have / a.need})` }} />
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Earned({ v, desk, seen, onOpen }: { v: View; desk: boolean; seen: Set<AwardId>; onOpen: (a: Award) => void }) {
  const size = desk ? 80 : 64;
  // Hidden awards aren't counted, so the total doesn't give away how many there are.
  const total = [...v.earned, ...v.inReach, ...v.later].filter((a) => !a.hidden || a.on).length;
  return (
    <Panel desk={desk} title="Earned" hint={!desk && v.earned.length ? `${v.earned.length} of ${total}` : undefined} className={desk ? 'col-span-6 xl:col-span-12' : ''}>
      <ul className={`grid ${desk ? 'grid-cols-5 gap-x-3 gap-y-5 xl:grid-cols-9' : 'grid-cols-3 gap-x-2 gap-y-4'}`}>
        {v.earned.map((a) => (
          <li key={a.id} className="flex">
            <button type="button" onClick={() => onOpen(a)} className={`press relative flex w-full flex-col items-center text-center ${desk ? 'hover-fill gap-2 rounded-2xl px-1.5 pb-2 pt-2' : 'gap-1.5 rounded-2xl px-1 pb-1 pt-0.5'}`}>
              <Medal a={a} state="earned" size={size} />
              {!seen.has(a.id) && <span className={`absolute rounded-full bg-tint px-1.5 text-caption font-bold leading-4.5 text-on-tint ${desk ? 'right-4 top-2.5' : 'right-2 top-1'}`}>New</span>}
              <span className={`line-clamp-3 min-h-[2.5em] grow font-semibold leading-tight ${desk ? 'text-subhead' : 'text-footnote'}`}>{a.title}</span>
              <span className={`num text-label2 ${desk ? '-mt-1 text-footnote' : 'text-caption'}`}>{a.on && dayMonth.format(dayOfKey(a.on))}</span>
            </button>
          </li>
        ))}
        {v.later.map((a) => (
          <li key={a.id}>
            <button type="button" onClick={() => onOpen(a)} className={`press flex w-full flex-col items-center text-center ${desk ? 'hover-fill gap-2 rounded-2xl px-1.5 pb-2 pt-2' : 'gap-1.5 rounded-2xl px-1 pb-1 pt-0.5'}`}>
              <Medal a={a} state="later" size={size} />
              <span className={`line-clamp-3 min-h-[2.5em] leading-tight ${desk ? 'text-subhead' : 'text-footnote'} ${a.hidden ? 'sr-only' : 'text-label2'}`}>
                {a.hidden ? 'Hidden until earned' : a.title}
                {!a.hidden && <span className="sr-only">, locked</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function Awards({ s }: { s: LibraryState }) {
  const desk = useDesktop();
  const v = useMemo(() => awardsView(s, new Date()), [s]);
  const [ledger, setLedger] = useState(false);
  // The award stays picked after close so the sheet keeps its content while it leaves.
  const [picked, setPicked] = useState<Award | null>(null);
  const [mode, setMode] = useState<Mode>('earned');
  const [detail, setDetail] = useState(false);
  const [seen, setSeen] = useState(() => readSeen(deviceStore(), v.earned));
  const all = [...v.earned, ...v.inReach, ...v.later];
  const setOpen = (a: Award) => {
    // Opening a new award plays its unlock and retires the chip; the sheet keeps 'new' until it closes.
    const fresh = a.on !== null && !seen.has(a.id);
    setMode(a.on ? (fresh ? 'new' : 'earned') : v.inReach.includes(a) ? 'next' : 'later');
    if (fresh) {
      const next = new Set(seen).add(a.id);
      saveSeen(deviceStore(), next);
      setSeen(next);
    }
    setPicked(a);
    setDetail(true);
  };
  const overlays = (
    <>
      <Ledger v={v} desk={desk} open={ledger} onClose={() => setLedger(false)} />
      {picked && <AwardDetail a={picked} mode={mode} all={all} near={v.inReach} desk={desk} open={detail} onClose={() => setDetail(false)} />}
    </>
  );
  const level = <Level v={v} desk={desk} onLedger={() => setLedger(true)} />;
  if (desk) {
    return (
      <div className="grid grid-cols-6 items-stretch gap-4 xl:grid-cols-12">
        {level}
        <InReach v={v} desk onOpen={setOpen} />
        <Earned v={v} desk seen={seen} onOpen={setOpen} />
        {overlays}
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {level}
      <InReach v={v} desk={false} onOpen={setOpen} />
      <Earned v={v} desk={false} seen={seen} onOpen={setOpen} />
      {overlays}
    </div>
  );
}
