import { useState } from 'react';
import { ArrowUp, MicrophoneSlash } from '../ui/icons';
import { micSentence } from '../app/mic';
import { useShortcuts } from '../app/shortcuts';
import { useInputState } from '../audio/browser';
import { patternOf } from '../audio/pattern';
import { useStrumPattern } from '../audio/strumTiming';
import { useSavedPatterns } from '../app/strumPatterns';
import type { Outcome } from '../plan/run';
import type { Task } from '../store/model';
import { InfoTip } from '../ui/InfoTip';
import { useDesktop } from '../ui/media';
import { useSidewaysPhone } from '../ui/orientation';
import { StrumRow } from '../drills/strumRow';
import { usePatternTempo } from './tempoKeys';
import { useStopwatch } from './clock';
import { ClickFix, FixSlot, TIMING_UNIT, Uncounted } from './drill';
import type { SessionBar } from './coachBar';
import { DrillActs, Foot } from './drillFoot';
import { DeskDrill, mmss, Page, ResultTop, Top } from './frame';
import { MetronomeView, useHeardClicks } from './metronome';
import { AUTO_NEXT, Result, ResultActions, SaveNote, useAutoNext, useOnEnd } from './result';
import { STANDING_WORD, standingAfter, type Standing } from './standing';

/** The drill's name in the top bar; the pattern's own name heads the screen below it. */
const TITLE = 'Strum patterns';
export const PATTERN_UNIT = TIMING_UNIT;

const QUIET_LINE = 'Up strums too quiet to hear';
const QUIET_TIP = 'Brush the up strum through the top three strings a little harder, or bring the mic closer.';

const STROKE_HEIGHT = ['h-2.5', 'h-3.75', 'h-5'] as const;

/** How settled the pattern is: three rising strokes fill (new 0, learning 1-2, automatic 3); the one just gained pops. */
function StandingMeter({ n, grew }: { n: Standing; grew: boolean }) {
  return (
    <span className="flex shrink-0 items-end gap-1" role="img" aria-label={STANDING_WORD[n]}>
      {STROKE_HEIGHT.map((h, i) => (
        <span key={h} className={`w-1.5 rounded-full ${h} ${i < n ? 'bg-tint' : 'bg-cell2'} ${grew && i === n - 1 ? 'fx-pop-late origin-bottom' : ''}`} />
      ))}
    </span>
  );
}

type PatternProps = {
  task: Task;
  coached: boolean;
  nextLabel?: string | null;
  session?: SessionBar;
  /** This task's previous in-time percent and its best. */
  last?: number;
  best?: number;
  /** How settled the pattern was before today, and today's best counted take so far; absent in Any drill, which keeps no score. */
  standing?: { before: Standing; todayBest?: number };
  onSettle: (outcome: Outcome, seconds: number, score?: { value: number; unit: string; best: boolean }) => void;
  onNext: () => void;
  onSkipNext: () => void;
  onEnd: () => void;
  note?: string | null;
};

type Phase = 'running' | 'paused' | 'ended';

/** Strum patterns: the task's pattern round and round on the click, scored by how many strokes land in time. */
export function StrumPatterns({ task, coached, nextLabel, session, last, best, standing, onSettle, onNext, onSkipNext, onEnd, note }: PatternProps) {
  const desk = useDesktop();
  const sideways = useSidewaysPhone();
  const mic = useInputState();
  const pattern = patternOf(task, useSavedPatterns());
  const tempo = usePatternTempo(task, pattern);
  const { bpm, on: clickOn } = tempo;

  // As it was when this take began: recording the take updates the prop, and the take must not count twice.
  // Again takes a fresh copy, which by then holds the take just recorded.
  const [standingAtStart, setStandingAtStart] = useState(standing);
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
  const view = useStrumPattern(pattern, takeBpm, { running: phase === 'running' && micLive && tempo.ready, clickOn, epoch, over: phase === 'ended' });

  // A take the mic dropped part-way, mostly silence, or with the ups unheard is shown but not kept.
  const [dropped, setDropped] = useState(false);
  if (phase === 'running' && !micLive && !dropped) setDropped(true);
  const withheld = dropped || view.quietUp || view.percent === null || (played > 0 && view.quietMs >= (played * 1000) / 2);
  const value = view.percent ?? 0;
  const result = withheld ? (view.strums === 0 && !dropped ? 'zero' : 'withheld') : best === undefined ? 'first' : value > best ? 'best' : 'normal';

  const over = phase === 'ended';
  useOnEnd(over, () => {
    const kept = result !== 'withheld' && result !== 'zero';
    onSettle(withheld ? 'uncounted' : 'done', total, kept ? { value, unit: PATTERN_UNIT, best: result === 'best' } : undefined);
    tempo.settle(withheld ? undefined : value);
  });
  useHeardClicks(view.at, tempo);
  const beats = pattern.strokes.length / pattern.perClick;

  const [auto, restartAuto] = useAutoNext(coached && over && !note, onNext);

  const pause = () => setPhase((p) => (p === 'running' ? 'paused' : p === 'paused' ? 'running' : p));
  const again = () => {
    reset();
    tempo.restart();
    setStandingAtStart(standing);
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

  if (over) {
    // An uncounted take (too quiet, too few strums, none) adds nothing to today.
    const shown = standingAtStart && standingAfter(standingAtStart.before, withheld ? undefined : value, standingAtStart.todayBest);
    const moved = shown?.grew ? ` Now ${STANDING_WORD[shown.after].toLowerCase()}.` : '';
    const sr = (view.quietUp ? `${pattern.name} not counted: up strums too quiet.` : result === 'withheld' ? 'Too few strums to measure.' : result === 'zero' ? 'No strums heard.' : result === 'best' ? `${value} percent in time. New best, up from ${best}.` : `${value} percent in time.`) + moved;
    const extra = (
      <div className={`flex w-full flex-col gap-2 rounded-card bg-cell ${desk ? 'px-5 py-4' : 'px-3.5 py-3 flat-phone:gap-1 flat-phone:py-1.5'} ${view.quietUp ? 'shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--bad)_50%,transparent)]' : ''}`}>
        <div className="flex items-center gap-3">
          <span className="min-w-0 flex-1 truncate text-body font-semibold">{pattern.name}</span>
          {shown && <StandingMeter n={shown.after} grew={shown.grew} />}
        </div>
        <StrumRow pattern={pattern} now={view.quietUp ? pattern.strokes.length : -1} small quietUp={view.quietUp} />
        {view.quietUp && (
          <p className="flex items-center gap-1.5 text-subhead font-semibold" role="note">
            <ArrowUp size={16} weight="bold" className="text-bad" aria-hidden />
            {QUIET_LINE}
          </p>
        )}
      </div>
    );
    return (
      <Page>
        {session ? session.top : <ResultTop title={TITLE} onClose={onEnd} />}
        <Result kind={result} value={result === 'withheld' ? '–' : value} unit={result === 'withheld' ? undefined : PATTERN_UNIT} last={last} best={best} sr={sr} zeroLine="No strums heard" extra={result === 'zero' ? undefined : extra} />
        <SaveNote note={note} />
        {coached && nextLabel !== undefined ? <ResultActions coached next={nextLabel ?? 'Finish'} left={auto} of={AUTO_NEXT} onAgain={again} onNext={onNext} onSkip={onSkipNext} /> : <ResultActions onAgain={again} onDone={onNext} />}
      </Page>
    );
  }

  const paused = phase === 'paused';
  const deaf = clickOn && view.click === 'deaf';
  const blocked = !clickOn || deaf;
  const now = blocked ? -1 : view.slot;
  const quiet = micLive && !blocked && view.quietUp;
  const sr = !micLive ? micSentence(mic) : paused ? 'Paused.' : !clickOn ? 'The click is off.' : deaf ? 'The microphone cannot hear the click.' : quiet ? 'The up strums are too quiet to hear.' : view.percent === null ? `${pattern.name}. Listening for the click.` : `${value} percent in time.`;
  const quietLine = (
    <p className={`flex h-8 items-center gap-2 text-callout font-semibold ${quiet ? '' : 'invisible'}`} role={quiet ? 'alert' : undefined} aria-hidden={!quiet}>
      <ArrowUp size={20} weight="bold" className="text-bad" aria-hidden />
      {QUIET_LINE}
      <InfoTip text={QUIET_TIP} />
    </p>
  );
  const fix = blocked && <ClickFix clickOn={clickOn} onTurnOn={metronome} onRetry={again} />;
  const head = (size: string) => (
    <div className="flex items-center justify-between gap-3">
      <h2 className={`font-bold ${size}`}>{pattern.name}</h2>
      {!micLive ? <Uncounted /> : !desk && sideways && quiet && quietLine}
    </div>
  );
  const status = !micLive ? (
    <p aria-hidden className="flex items-center justify-center gap-2 pb-3 text-center text-callout font-semibold text-label2">
      <MicrophoneSlash size={20} weight="bold" className="shrink-0 text-bad" aria-hidden />
      {micSentence(mic)}
    </p>
  ) : null;
  const actions = (
    <DrillActs paused={paused} coached={coached} againKey="A" onPause={pause} onAgain={again} onSkip={onSkipNext} onEnd={onEnd} />
  );
  const bar = <MetronomeView bpm={bpm} auto={tempo.auto} on={clickOn} live={micLive} beat={clickOn && view.at >= 0 ? view.at % beats : null} beats={beats} onToggle={metronome} onStep={step} fill />;

  if (desk) {
    return (
      <Page sr={sr}>
        <Top title={TITLE} clock={mmss(left)} clockLabel={`${left} seconds left`} rail={session?.rail(total ? played / total : 0)} />
        <DeskDrill
          label={pattern.name}
          stage={
            <div className="flex w-full max-w-(--pattern-desk) flex-col gap-8">
              {head('text-large')}
              <StrumRow pattern={pattern} now={now} huge quietUp={quiet} />
              <FixSlot fix={fix && <div className="mx-auto max-w-(--fix-desk)">{fix}</div>} at="top-0" cover>
                {quietLine}
              </FixSlot>
            </div>
          }
          side={bar}
        />
        {status}
        {actions}
      </Page>
    );
  }

  return (
    <Page sr={sr}>
      <Top title={TITLE} clock={mmss(left)} clockLabel={`${left} seconds left`} end={{ label: 'End', onClick: onEnd }} rail={session?.rail(total ? played / total : 0)} />
      <FixSlot fix={fix} at="top-1/2 -translate-y-1/2" cover fill="justify-center gap-6">
        {head('text-title1')}
        <StrumRow pattern={pattern} now={now} big quietUp={quiet} />
        {/* The quiet line hangs under the pattern in a zero-height slot (its gap cancelled), so the
            centred pattern stays where the design has it when the line comes and goes. Sideways it sits by the name. */}
        <div className="relative -mt-6">{quiet && !sideways && <div className="absolute inset-x-0 top-0 pt-6">{quietLine}</div>}</div>
      </FixSlot>
      {status}
      <Foot above={bar}>{actions}</Foot>
    </Page>
  );
}
