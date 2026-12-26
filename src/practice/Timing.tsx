import { useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, MicrophoneSlash } from '../ui/icons';
import { micSentence } from '../app/mic';
import { useShortcuts } from '../app/shortcuts';
import { useInputState } from '../audio/browser';
import { IN_TIME_MS, PICK_IN_TIME_MS } from '../audio/groove';
import { BAR, grooveOf, useStrumTiming } from '../audio/strumTiming';
import type { Outcome } from '../plan/run';
import type { Task } from '../store/model';
import { InfoTip } from '../ui/InfoTip';
import { useDeskStep, useDesktop } from '../ui/media';
import { useStopwatch } from './clock';
import { BestTrack, ClickFix, Count, DrillMeter, FixSlot, TIMING_UNIT, Uncounted, Verdict } from './drill';
import type { SessionBar } from './coachBar';
import { DrillActs, Foot } from './drillFoot';
import { DeskDrill, mmss, Page, ResultTop, RunLog, SideCard, Top, counted } from './frame';
import { GrooveRail } from './GrooveRail';
import { MetronomeView, useHeardClicks } from './metronome';
import { AUTO_NEXT, Result, ResultActions, SaveNote, useAutoNext, useOnEnd } from './result';
import { angledFrom, doneOf, HALVES, halfAt, halvesOf } from './picking';
import { PickTilt, Tilt } from './PickTilt';
import { useTimingTempo } from './tempoKeys';

/** The click a hit was met on: the view builds the two lists together, so a gap is a bug. */
function clickOf(clicks: readonly number[], i: number): number {
  const k = clicks[i];
  if (k === undefined) throw new Error(`Strum timing: hit ${i} has no click`);
  return k;
}

const signed = (ms: number) => `${ms > 0 ? '+' : ms < 0 ? '−' : ''}${Math.abs(Math.round(ms))}`;

type TimingProps = {
  task: Task;
  coached: boolean;
  nextLabel?: string | null;
  session?: SessionBar;
  /** This task's previous in-time percent and its best. */
  last?: number;
  best?: number;
  onSettle: (outcome: Outcome, seconds: number, score?: { value: number; unit: string; best: boolean }) => void;
  onNext: () => void;
  onSkipNext: () => void;
  onEnd: () => void;
  note?: string | null;
};

type Phase = 'running' | 'paused' | 'ended';

/**
 * One strum or pick on every click, scored by how many land in time. Strum timing is a down strum each; alternate
 * picking goes down then up, the pick flat for the first half and angled for the second (picking.ts).
 */
export function StrumTiming({ task, coached, nextLabel, session, last, best, onSettle, onNext, onSkipNext, onEnd, note }: TimingProps) {
  const desk = useDesktop();
  const wide = useDeskStep() >= 2;
  const mic = useInputState();
  const picks = task.drill === 'picking';
  const asked = picks ? 'One pick on every click, down then up' : 'One down strum on every click';
  const none = picks ? 'No picks heard' : 'No strums heard';
  const inTimeMs = picks ? PICK_IN_TIME_MS : IN_TIME_MS;
  const tempo = useTimingTempo(task);
  const { bpm, on: clickOn } = tempo;

  const [held, setPhase] = useState<Phase>('running');
  const [epoch, setEpoch] = useState(0);
  const total = task.seconds;
  const [played, reset] = useStopwatch(held === 'running', total);
  const left = Math.max(0, total - played);
  const phase: Phase = held === 'running' && played >= total ? 'ended' : held;
  const micLive = mic.status === 'live';
  // The take keeps the tempo it ran at: the tempo settle picks for the next run would otherwise reset the take under its result.
  const [takeBpm, setTakeBpm] = useState(bpm);
  if (phase !== 'ended' && takeBpm !== bpm) setTakeBpm(bpm);
  const view = useStrumTiming(takeBpm, { running: phase === 'running' && micLive && tempo.ready, clickOn, epoch, over: phase === 'ended', picks });
  const angled = angledFrom(total, takeBpm);
  const half = halfAt(view.at, angled);
  const tilt = (big: boolean) => <PickTilt now={half} done={doneOf(view.at, angled, Math.ceil((total * takeBpm) / 60))} big={big} />;

  // A take the mic dropped part-way, or that was mostly silence, is shown but not kept: the best stays honest.
  const [dropped, setDropped] = useState(false);
  if (phase === 'running' && !micLive && !dropped) setDropped(true);
  const withheld = dropped || view.percent === null || (played > 0 && view.quietMs >= (played * 1000) / 2);
  const value = view.percent ?? 0;
  const result = withheld ? (view.hits.length === 0 && !dropped ? 'zero' : 'withheld') : best === undefined ? 'first' : value > best ? 'best' : 'normal';

  const over = phase === 'ended';
  useOnEnd(over, () => {
    const kept = result !== 'withheld' && result !== 'zero';
    onSettle(withheld ? 'uncounted' : 'done', total, kept ? { value, unit: TIMING_UNIT, best: result === 'best' } : undefined);
    tempo.settle(withheld ? undefined : value);
  });
  useHeardClicks(view.at, tempo);

  const [auto, restartAuto] = useAutoNext(coached && over && !note, onNext);

  const pause = () => setPhase((p) => (p === 'running' ? 'paused' : p === 'paused' ? 'running' : p));
  const again = () => {
    reset();
    tempo.restart();
    setEpoch((e) => e + 1);
    setDropped(false);
    restartAuto();
    setPhase('running');
  };
  const metronome = tempo.toggle;
  // A new tempo starts the take over: one take is scored at one tempo.
  const step = (d: number) => {
    tempo.nudge(d);
    tempo.restart();
    reset();
    setDropped(false);
  };
  const skip = coached ? { s: onSkipNext } : {};
  useShortcuts(over ? { a: again, Enter: onNext, Escape: session?.exit ?? onEnd, ...skip } : { Space: pause, a: again, ...(micLive ? { m: metronome } : {}), Escape: onEnd, ...skip }, { modal: false });

  const { mean, spread } = grooveOf(view.hits);

  if (over) {
    const sr = result === 'withheld' ? 'Too few beats to measure.' : result === 'zero' ? `${none}.` : result === 'best' ? `${value} percent in time. New best, up from ${best}.` : `${value} percent in time, ${counted(Math.abs(Math.round(mean)), 'millisecond')} ${mean < 0 ? 'ahead' : 'behind'}, spread ${Math.round(spread)}.`;
    const halves = picks ? halvesOf(view.hits, view.clicks, angled, Math.max(view.at, ...view.clicks), 60 / takeBpm) : null;
    const fig = (n: string, unit: string, label: string, tip?: ReactNode) => (
      <div key={label} className="flex flex-1 flex-col items-center gap-0.5 rounded-card bg-cell py-3 sideways:justify-center flat-phone:py-1.5">
        <span className="num text-title2 font-bold">
          {n}
          <span className="ml-0.5 text-callout text-label2">{unit}</span>
        </span>
        <span className="flex items-center text-subhead text-label2">
          {label}
          {tip}
        </span>
      </div>
    );
    const extra =
      result === 'withheld' || result === 'zero' ? undefined : (
        <div className="flex w-full flex-col gap-3 sideways:flex-row sideways:gap-2 sideways:*:min-w-0 sideways:*:flex-1">
          <GrooveRail hits={view.hits} big={desk} picks={picks} />
          <div className="flex gap-2">
            {halves ? (
              HALVES.map((h) => fig(halves[h] === null ? '–' : `${halves[h]}`, halves[h] === null ? '' : '%', h, <span className="ml-1.5"><Tilt half={h} size={20} /></span>))
            ) : (
              <>
                {fig(signed(mean), 'ms', 'Average')}
                {fig(`±${Math.round(spread)}`, 'ms', 'Spread', <InfoTip text="How far your strums wander from each other. Smaller is steadier." />)}
              </>
            )}
          </div>
        </div>
      );
    return (
      <Page>
        {session ? session.top : <ResultTop title={task.title} onClose={onEnd} />}
        <Result kind={result} value={result === 'withheld' ? '–' : value} unit={result === 'withheld' ? undefined : TIMING_UNIT} last={last} best={best} sr={sr} zeroLine={none} extra={extra} />
        <SaveNote note={note} />
        {coached && nextLabel !== undefined ? <ResultActions coached next={nextLabel ?? 'Finish'} left={auto} of={AUTO_NEXT} onAgain={again} onNext={onNext} onSkip={onSkipNext} /> : <ResultActions onAgain={again} onDone={onNext} />}
      </Page>
    );
  }

  const paused = phase === 'paused';
  const deaf = clickOn && view.click === 'deaf';
  const blocked = !clickOn || deaf;
  const waiting = !blocked && view.hits.length === 0;
  const fx = blocked ? 'listening' : view.fx;
  const sr = !micLive ? micSentence(mic) : paused ? 'Paused.' : !clickOn ? 'The click is off.' : deaf ? 'The microphone cannot hear the click.' : waiting ? 'Listening for the click.' : `${picks ? `${half} pick. ` : ''}${value} percent in time.`;
  const newBest = best !== undefined && value > best;
  const dash = (
    <span aria-hidden className="num leading-[0.9] font-bold text-label3" style={{ fontSize: 'var(--count-drill)' }}>
      –
    </span>
  );
  const read = !micLive ? (
    <Uncounted />
  ) : blocked || waiting ? (
    dash
  ) : (
    <div className={`flex flex-col items-end ${desk ? 'w-60' : 'w-full'}`}>
      <div className="flex items-end">
        <Count value={value} />
        <span className={`num pb-1 font-bold ${desk ? 'text-title1' : 'text-title3'}`}>%</span>
      </div>
      <div className="mt-3 w-full">
        <BestTrack value={value} last={last} best={best} big={desk} newBest={newBest} unit={TIMING_UNIT} />
      </div>
    </div>
  );
  const fix = blocked && <ClickFix clickOn={clickOn} onTurnOn={metronome} onRetry={again} />;
  // A pick goes down on the odd clicks of the bar and up on the even ones.
  const Arrow = picks && view.at % 2 === 1 ? ArrowUp : ArrowDown;
  const arrow = (size: string, icon: number) => (
    <span role="img" aria-label={asked} className={`grid place-items-center rounded-full ${size} ${blocked ? 'bg-cell2 text-label3-graphic' : 'bg-tint text-on-tint'}`}>
      <Arrow size={icon} weight="bold" aria-hidden />
    </span>
  );
  const status = !micLive ? (
    <p aria-hidden className="flex items-center justify-center gap-2 pb-3 text-center text-callout font-semibold text-label2">
      <MicrophoneSlash size={20} weight="bold" className="shrink-0 text-bad" aria-hidden />
      {micSentence(mic)}
    </p>
  ) : null;
  const bar = <MetronomeView bpm={bpm} auto={tempo.auto} on={clickOn} live={micLive} beat={clickOn && view.at >= 0 ? view.at % BAR : null} onToggle={metronome} onStep={step} />;
  const actions = (
    <DrillActs paused={paused} coached={coached} againKey="A" onPause={pause} onAgain={again} onSkip={onSkipNext} onEnd={onEnd} />
  );

  if (desk) {
    const log = wide && <RunLog rows={blocked ? [] : view.hits.map((h, i) => ({ left: Math.max(0, total - Math.floor((clickOf(view.clicks, i) * 60) / bpm)), chord: signed(h), unit: 'ms', ok: Math.abs(h) <= inTimeMs })).reverse()} />;
    return (
      <Page sr={sr}>
        <Top title={task.title} clock={mmss(left)} clockLabel={`${counted(left, 'second')} left`} rail={session?.rail(total ? played / total : 0)} />
        <DeskDrill
          label={asked}
          fx={fx}
          log={log}
          stage={
            <>
              <div className="flex items-center gap-6">
                {arrow('size-44', 96)}
                <div className="flex size-16 items-center justify-center">
                  <Verdict fx={fx} beat={view.beat} big />
                </div>
              </div>
              {picks && <div className="w-full max-w-(--rail-desk)">{tilt(true)}</div>}
              {/* On a short window the card would hang past the stage's clipped edge, so it covers the rail it empties.
                  With the mic off there is no rail to cover and the mic sentence is the one thing to fix, so no card. */}
              <FixSlot fix={micLive && fix && <div className="mx-auto max-w-(--fix-desk)">{fix}</div>} at="top-full mt-6 short-desk:top-1/2 short-desk:mt-0 short-desk:-translate-y-1/2" className="w-full max-w-(--rail-desk)">
                {micLive && <div className={fix ? 'short-desk:invisible' : undefined}><GrooveRail hits={blocked ? [] : view.hits} big picks={picks} /></div>}
              </FixSlot>
            </>
          }
          side={
            <>
              <SideCard className="flex flex-1 flex-col justify-end [&>div]:w-full!">{read}</SideCard>
              {bar}
              {micLive && (
                <SideCard label="Input level">
                  <DrillMeter fx={fx} big />
                </SideCard>
              )}
            </>
          }
        />
        {status}
        {actions}
      </Page>
    );
  }

  return (
    <Page sr={sr}>
      <Top
        title={task.title}
        clock={mmss(left)}
        clockLabel={`${counted(left, 'second')} left`}
        end={{ label: 'End', onClick: onEnd }}
        rail={session?.rail(total ? played / total : 0)}
      />
      <FixSlot fix={fix} at="top-1/2 -translate-y-1/2" cover fill="justify-evenly gap-4 py-2 sideways:grid sideways:grid-cols-2 sideways:content-center sideways:items-center sideways:gap-x-6">
        <div>
          <div className="flex items-end justify-between gap-3">
            <div className="flex items-center gap-3">
              {arrow('size-24', 52)}
              <Verdict fx={fx} beat={view.beat} />
            </div>
            <div className="flex w-33 justify-end pb-1">{read}</div>
          </div>
          {micLive && (
            <div className="mt-4">
              <DrillMeter fx={fx} />
            </div>
          )}
        </div>
        {picks ? (
          <div className="flex flex-col gap-4 flat-phone:gap-2">
            {tilt(false)}
            {micLive && <GrooveRail hits={blocked ? [] : view.hits} picks />}
          </div>
        ) : (
          micLive && <GrooveRail hits={blocked ? [] : view.hits} />
        )}
      </FixSlot>
      {status}
      <Foot above={bar}>{actions}</Foot>
    </Page>
  );
}
