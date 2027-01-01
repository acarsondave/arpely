import { useEffect, useState, type ReactNode } from 'react';
import { Trophy } from '../ui/icons';
import { useInputState } from '../audio/browser';
import { useDrillRecord } from '../audio/drillRecord';
import { useHeardNotes } from '../audio/notes';
import { useShortcuts } from '../app/shortcuts';
import { keepClick } from '../drills/lastSetup';
import type { Outcome } from '../plan/run';
import type { Task } from '../store/model';
import { SrLive } from '../ui/feedback';
import { useDesktop } from '../ui/media';
import { useStopwatch } from './clock';
import { DrillMeter } from './drill';
import type { SessionBar } from './coachBar';
import { DrillActs, Foot } from './drillFoot';
import { mmss, Page, ResultTop, Top } from './frame';
import { MetronomeView } from './metronome';
import { useSpiderClick } from './spiderClick';
import { AUTO_NEXT, ResultActions, SaveNote, useAutoNext, useOnEnd } from './result';
import { bestClean, freshRun, hearSpider, notesPerMin, pauseRun, retune, runEvenness, SPIDER_BPM, spiderSequence, type Run, type SpiderConfig } from '../drills/spider';

const TITLE = 'Spider';
export const SPIDER_UNIT = 'bpm';
/** Strings low to high, as a player names them; the high one is a small e. */
const STRING_NAMES = ['E', 'A', 'D', 'G', 'B', 'e'];
const STRING_SPOKEN = ['low E', 'A', 'D', 'G', 'B', 'high E'];
/** The evenness graph's floor: bars are drawn from 60% up, where the differences are. */
const GRAPH_FLOOR = 60;

/** The ramp's steps to label under the graph: each at least LABEL_GAP of the width past the last, so none
    overlap. A quarter keeps two three-digit labels apart even where the last one is set flush right, on a
    sideways 568 phone's 214px graph. */
const LABEL_GAP = 0.25;
function stepLabels(steps: [number, number][], bars: number): [number, number][] {
  const out: [number, number][] = [];
  for (const s of steps) if (!out.length || (s[0] - (out.at(-1) as [number, number])[0]) / bars >= LABEL_GAP) out.push(s);
  return out;
}

type SpiderProps = {
  task: Task;
  cfg: SpiderConfig;
  coached: boolean;
  nextLabel?: string | null;
  session?: SessionBar;
  best?: number;
  onSettle: (outcome: Outcome, seconds: number, score?: { value: number; unit: string; best: boolean }) => void;
  onNext: () => void;
  onSkipNext: () => void;
  onEnd: () => void;
  note?: string | null;
};

const stat = (v: ReactNode, l: string, big?: boolean) => (
  <div className="flex flex-col items-center gap-1 rounded-card bg-cell py-3 tiny-phone:py-2">
    <span className={`num font-bold ${big ? 'text-title1' : 'text-title2'}`}>{v}</span>
    <span className="text-footnote font-semibold text-label2">{l}</span>
  </div>
);

/** Spider: just for fun, no pass or fail. The tracker follows the 1-2-3-4 walk; a missed note stops nothing. */
export function Spider({ task, cfg, coached, nextLabel, session, best, onSettle, onNext, onSkipNext, onEnd, note }: SpiderProps) {
  const desk = useDesktop();
  const total = task.seconds;
  const [held, setPhase] = useState<'running' | 'paused'>('running');
  const [played, reset] = useStopwatch(held === 'running', total);
  const left = Math.max(0, total - played);
  const over = played >= total;
  const running = held === 'running' && !over;
  const [epoch, setEpoch] = useState(0);
  const [seq] = useState(() => spiderSequence(cfg.fret));
  const [run, setRun] = useState<Run>(() => freshRun(cfg.bpm));
  // The click can be stopped and the tempo moved mid-drill; Again starts from the tempo last set by hand.
  const [clickOn, setClickOn] = useState(cfg.click);
  const [base, setBase] = useState(cfg.bpm);
  const hearing = { click: clickOn, ramp: cfg.ramp };
  const micLive = useInputState().status === 'live';

  const record = useDrillRecord(`${task.id}|spider`, epoch, over);
  useEffect(() => {
    if (!running) return;
    record.start(() => ({ kind: 'spider', targets: [], pool: [], capo: null, settings: { ...cfg } }), { key: `${task.id}|spider`, epoch });
  }, [running, record, task.id, epoch, cfg]);

  const { clock, beat } = useSpiderClick(run, running && clickOn, epoch);
  const counting = clock !== null && clock.pos < 0;

  useHeardNotes(running, (midi, _cents, at) => {
    const pos = clock ? Math.round(clock.exact(at) * 100) / 100 : null;
    record.log?.event({ kind: 'played', midi, pos });
    // The note's own time (not `pos`'s quarter steps, nor when detection got round to it) gates the count-in.
    if (!running || (clock && clock.exact(at) < -0.5)) return;
    setRun((r) => hearSpider(seq, r, midi, at, hearing));
  });
  // A mark a bar, not a note: two minutes of notes would pass the diagnostics' mark cap.
  const lastBar = run.bars.at(-1);
  useEffect(() => {
    if (lastBar) record.log?.mark('bar', `${lastBar.clean ? 'clean' : 'miss'} ${lastBar.played ?? '-'}`);
  }, [lastBar, record]);

  // The best before this take, held once it ends: once the take is saved, the library's best includes it
  // and the trophy would go.
  const [heldBest, setHeldBest] = useState<{ v: number | undefined } | null>(null);
  const before = heldBest ? heldBest.v : best;
  const clean = bestClean(run);
  const isBest = clean !== null && (before === undefined || clean > before);
  useOnEnd(over, () => {
    setHeldBest({ v: best });
    onSettle('done', total, clean === null ? undefined : { value: clean, unit: SPIDER_UNIT, best: isBest });
  });
  const [auto, restartAuto] = useAutoNext(coached && over && !note, onNext);

  const pause = () => {
    if (held === 'running') setRun(pauseRun);
    setPhase((p) => (p === 'running' ? 'paused' : 'running'));
  };
  const again = () => {
    reset();
    setHeldBest(null);
    setRun(freshRun(base));
    setEpoch((e) => e + 1);
    restartAuto();
    setPhase('running');
  };
  // The take's record holds the setup's click; a mark notes it stopping or starting mid-run.
  const toggleClick = () => {
    record.log?.mark('click', clickOn ? 'off' : 'on');
    setClickOn(!clickOn);
    keepClick('spiderConfig', !clickOn);
  };
  const skip = coached ? { s: onSkipNext } : {};
  useShortcuts(over ? { a: again, Enter: onNext, Escape: session?.exit ?? onEnd, ...skip } : { Space: pause, ...(micLive ? { m: toggleClick } : {}), Escape: onEnd, ...skip }, { modal: false });

  const even = runEvenness(run);
  if (over) {
    const shown = clean ?? before;
    const sr = run.heard === 0 ? 'No notes heard.' : `${clean === null ? 'No clean bar yet.' : `${clean} bpm clean.`}${even === null ? '' : ` Evenness ${even} percent.`} Best ${run.bestStreak} in a row.${isBest ? ' New best.' : ''}`;
    const bars = run.bars;
    const label = even === null ? 'Evenness by bar' : `Evenness by bar, ${run.bars.length} bars, ${even} percent overall`;
    return (
      <Page>
        {session ? session.top : <ResultTop title={TITLE} onClose={onEnd} />}
        <SrLive>{sr}</SrLive>
        {run.heard === 0 ? (
          <p className="mx-auto flex flex-1 items-center text-title3 font-semibold text-label2" aria-hidden>
            No notes heard
          </p>
        ) : (
        <div className={`mx-auto flex min-h-0 w-full max-w-(--result-w) flex-1 flex-col justify-center gap-5 py-2 tiny-phone:gap-3 sideways:gap-3 sideways:py-0 ${bars.length > 0 ? 'sideways:grid sideways:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] sideways:content-center' : ''}`}>
          <div className="flex items-end justify-center gap-3 sideways:items-baseline" aria-hidden>
            {isBest && <Trophy size={44} weight="fill" className="fx-pop mb-3 text-tint sideways:mb-0" />}
            <span className={`num glyph-song sideways:[--glyph-song:var(--text-display-m)] ${clean === null ? 'text-label3' : ''}`}>{shown ?? '–'}</span>
            <span className="pb-3 sideways:pb-0 text-title3 font-semibold text-label2">{clean === null && shown !== undefined ? 'bpm best' : 'bpm clean'}</span>
          </div>
          {bars.length > 0 && (
            <div className="rounded-panel bg-cell px-4 pt-4 pb-3 sideways:col-start-2 sideways:row-span-2 sideways:row-start-1 sideways:flex sideways:flex-col sideways:px-3 sideways:pt-3 sideways:pb-2">
              <div className={`flex h-28 items-end tiny-phone:h-20 sideways:h-auto sideways:flex-1 ${bars.length > 40 ? 'gap-px' : bars.length > 24 ? 'gap-1 sideways:gap-px' : 'gap-1'}`} role="img" aria-label={label}>
                {bars.map((b, i) => (
                  <span key={i} className={`flex-1 rounded-micro ${b.even === null ? 'bg-track' : 'bg-tint'}`} style={{ height: `${Math.max(4, (((b.even ?? GRAPH_FLOOR) - GRAPH_FLOOR) / (100 - GRAPH_FLOOR)) * 100)}%` }} />
                ))}
              </div>
              <div className="relative mt-2 h-5 text-footnote font-semibold text-label2" aria-hidden>
                {stepLabels(run.steps, bars.length).map(([at, bpm]) => (
                  <span key={at} className={`num absolute ${at / bars.length > 0.9 ? '-translate-x-full' : ''}`} style={{ left: `${(at / bars.length) * 100}%` }}>
                    {bpm}
                  </span>
                ))}
              </div>
            </div>
          )}
          <div className="grid grid-cols-3 gap-2">
            {stat(even === null ? '–' : `${even}%`, 'evenness')}
            {stat(run.bestStreak, 'best in a row')}
            {stat(mmss(played), 'minutes')}
          </div>
        </div>
        )}
        <SaveNote note={note} />
        {coached && nextLabel !== undefined ? <ResultActions coached next={nextLabel ?? 'Finish'} left={auto} of={AUTO_NEXT} onAgain={again} onNext={onNext} onSkip={onSkipNext} /> : <ResultActions onAgain={again} onDone={onNext} />}
      </Page>
    );
  }

  const paused = held === 'paused';
  const at = seq[run.at % seq.length] as (typeof seq)[number];
  const up = run.at % seq.length < seq.length / 2;
  const finger = at.finger - 1;
  const stringAt = 5 - at.s;
  const rate = notesPerMin(run.heard, played);
  const shownBest = Math.max(clean ?? 0, before ?? 0) || null;
  // Said per bar, not per note: a polite region would otherwise talk over the playing five times a second.
  const sr = paused ? 'Paused.' : counting ? 'Counting in.' : run.bars.length === 0 ? '' : `${run.streak} clean in a row, best ${run.bestStreak}. ${run.tempo} bpm.`;
  const freeBpm = run.bars.findLast((b) => b.played !== null)?.played;

  return (
    <Page>
      <SrLive>{sr}</SrLive>
      <Top title={TITLE} clock={mmss(left)} clockLabel={`${left} seconds left`} capo end={desk ? undefined : { label: 'End', onClick: onEnd }} rail={session?.rail(total ? played / total : 0)} />
      <div className="mx-auto flex min-h-0 w-full flex-1 flex-col justify-evenly gap-4 py-2 tiny-phone:gap-2 tiny-phone:py-1 sideways:grid sideways:grid-cols-2 sideways:content-center sideways:items-center sideways:gap-x-6">
        <div className="flex items-end justify-between gap-3">
          <div className="flex items-end gap-2">
            <span className="num glyph-song leading-none tiny-phone:[--glyph-song:var(--glyph-song-tiny)]">{clickOn ? run.tempo : (freeBpm ?? '–')}</span>
            <span className="pb-2 text-title3 font-semibold text-label2">bpm</span>
          </div>
          {shownBest !== null && (
            <div className="flex flex-col items-end gap-1 pb-2">
              <span className="num inline-flex items-center gap-1.5 text-title3 font-bold">
                <Trophy size={18} weight="fill" className="text-tint" aria-hidden />
                {shownBest}
              </span>
              <span className="text-footnote font-semibold text-label2">best clean</span>
            </div>
          )}
        </div>
        <div className="flex flex-col gap-3 rounded-panel bg-cell p-4 sideways:col-start-2 sideways:row-span-3 sideways:row-start-1 sideways:justify-between sideways:self-stretch tiny-phone:gap-2 tiny-phone:p-3">
          <div className="grid grid-cols-4 gap-2" role="img" aria-label={`Finger ${finger + 1}, fret ${at.f}`}>
            {[0, 1, 2, 3].map((i) => {
              const done = up ? i < finger : i > finger;
              return (
                <span key={i} className={`grid h-16 place-items-center rounded-xl text-title1 tiny-phone:h-12 font-bold ${i === finger ? 'bg-tint text-on-tint' : done ? 'bg-ok/15 text-ok' : 'bg-cell2 text-label2'}`}>
                  {i + 1}
                </span>
              );
            })}
          </div>
          <div className="grid grid-cols-6 gap-1.5" role="img" aria-label={`On the ${STRING_SPOKEN[stringAt]} string, going ${up ? 'up' : 'down'}`}>
            {STRING_NAMES.map((name, i) => (
              <span key={i} className={`grid h-9 place-items-center rounded-full text-subhead font-bold ${i === stringAt ? 'bg-cell2 text-label shadow-[inset_0_0_0_2px_var(--tint)]' : 'text-label2'}`}>
                {name}
              </span>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {stat(rate ?? '–', 'notes / min')}
          {stat(
            <>
              {run.streak}
              <span className="text-callout text-label2"> · best {run.bestStreak}</span>
            </>,
            'clean in a row',
          )}
        </div>
        <DrillMeter fx="listening" />
      </div>
      <Foot
        above={
          <MetronomeView bpm={run.tempo} auto={false} on={clickOn} live={micLive} beat={beat} range={SPIDER_BPM} bar onToggle={toggleClick}
            onStep={(d) => {
              const bpm = Math.min(SPIDER_BPM.max, Math.max(SPIDER_BPM.min, run.tempo + d));
              setBase(bpm);
              setRun((r) => retune(r, bpm));
            }}
          />
        }
      >
        <DrillActs paused={paused} coached={coached} onPause={pause} onAgain={again} onSkip={onSkipNext} onEnd={onEnd} />
      </Foot>
    </Page>
  );
}
