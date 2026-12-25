import { useEffect, useState } from 'react';
import { useShortcuts } from '../app/shortcuts';
import type { Outcome } from '../plan/run';
import type { Task } from '../store/model';
import { SrLive } from '../ui/feedback';
import { useDesktop } from '../ui/media';
import { circleIndex, NATURALS, nextQuestion, type Natural, type Question } from '../drills/circleQuiz';
import { Wheel } from '../drills/Wheel';
import { useCircleFit } from './circleFit';
import { useStopwatch } from './clock';
import { BestTrack, Count, Verdict } from './drill';
import type { SessionBar } from './coachBar';
import { DrillActs } from './drillFoot';
import { DeskDrill, mmss, Page, ResultTop, RunLog, SideCard, Top, type LogRow } from './frame';
import { MissedList } from './MissedList';
import { AUTO_NEXT, Result, ResultActions, SaveNote, useAutoNext, useOnEnd } from './result';

const TITLE = 'Note circle';
export const CIRCLE_UNIT = 'right';
/** A question unanswered this long shows its answer and moves on, counted as missed. */
const SLOW_MS = 8000;
/** How long a verdict stays before the next question: a right answer is a glance, a miss needs reading. */
const RIGHT_HOLD_MS = 700;
const MISS_HOLD_MS = 1600;
/** What happened to the question on screen: open, answered right, answered wrong, or left too long. */
type State = { q: Question; status: 'ask' | 'right' | 'wrong' | 'slow'; picked?: Natural; beat: number };
type Missed = { ask: string; answer: Natural };

type CircleProps = {
  task: Task;
  coached: boolean;
  nextLabel?: string | null;
  session?: SessionBar;
  last?: number;
  best?: number;
  onSettle: (outcome: Outcome, seconds: number, score?: { value: number; unit: string; best: boolean }) => void;
  onNext: () => void;
  onSkipNext: () => void;
  onEnd: () => void;
  note?: string | null;
};

type Phase = 'running' | 'paused';

/** Note circle: one question at a time ("After F"), answered from a tray of the naturals, scored by answers right. */
export function NoteCircle({ task, coached, nextLabel, session, last, best, onSettle, onNext, onSkipNext, onEnd, note }: CircleProps) {
  const desk = useDesktop();
  const fit = useCircleFit();
  const total = task.seconds;
  const [held, setPhase] = useState<Phase>('running');
  const [played, reset] = useStopwatch(held === 'running', total);
  const left = Math.max(0, total - played);
  const over = played >= total;
  const running = held === 'running' && !over;

  const [state, setState] = useState<State>(() => ({ q: nextQuestion(null), status: 'ask', beat: 0 }));
  const [right, setRight] = useState(0);
  const [answered, setAnswered] = useState(0);
  const [missed, setMissed] = useState<Missed[]>([]);
  /** Every tapped answer, newest first, for the desktop's session log. */
  const [log, setLog] = useState<LogRow[]>([]);

  const ask = () => setState((s) => ({ q: nextQuestion(s.q), status: 'ask', beat: s.beat + 1 }));

  // An open question times out into the answer; a shown verdict holds, then the next question comes.
  // Both timers only run while the clock does, so a pause freezes the question where it is.
  useEffect(() => {
    if (!running) return;
    if (state.status === 'ask') {
      const id = setTimeout(() => {
        setMissed((m) => [...m, { ask: state.q.ask, answer: state.q.answer }]);
        setState((s) => ({ ...s, status: 'slow' }));
      }, SLOW_MS);
      return () => clearTimeout(id);
    }
    const id = setTimeout(() => setState((s) => ({ q: nextQuestion(s.q), status: 'ask', beat: s.beat + 1 })), state.status === 'right' ? RIGHT_HOLD_MS : MISS_HOLD_MS);
    return () => clearTimeout(id);
  }, [running, state.status, state.beat, state.q]);

  const pick = (n: Natural) => {
    if (!running || state.status !== 'ask') return;
    setAnswered((a) => a + 1);
    setLog((l) => [{ left, chord: n, ok: n === state.q.answer }, ...l]);
    if (n === state.q.answer) {
      setRight((r) => r + 1);
      setState((s) => ({ ...s, status: 'right', picked: n }));
    } else {
      setMissed((m) => [...m, { ask: state.q.ask, answer: state.q.answer }]);
      setState((s) => ({ ...s, status: 'wrong', picked: n }));
    }
  };

  const result = answered === 0 ? 'zero' : best === undefined ? 'first' : right > best ? 'best' : 'normal';
  useOnEnd(over, () => {
    onSettle('done', total, result === 'zero' ? undefined : { value: right, unit: CIRCLE_UNIT, best: result === 'best' });
  });

  const [auto, restartAuto] = useAutoNext(coached && over && !note, onNext);

  const pause = () => setPhase((p) => (p === 'running' ? 'paused' : 'running'));
  const again = () => {
    reset();
    setRight(0);
    setAnswered(0);
    setMissed([]);
    setLog([]);
    restartAuto();
    setPhase('running');
    ask();
  };
  const skip = coached ? { s: onSkipNext } : {};
  useShortcuts(over ? { a: again, Enter: onNext, Escape: session?.exit ?? onEnd, ...skip } : { Space: pause, Escape: onEnd, ...skip }, { modal: false });

  if (over) {
    // A question asked twice and missed twice is one thing to learn, listed once.
    const list = missed.filter((m, i) => missed.findIndex((o) => o.ask === m.ask) === i);
    const sr = result === 'zero' ? 'Nothing answered.' : `${right} right.${list.length ? ` Missed ${list.length}.` : ''}${result === 'best' ? ` New best, up from ${best}.` : ''}`;
    const extra = list.length ? <MissedList rows={list} /> : undefined;
    return (
      <Page>
        {session ? session.top : <ResultTop title={TITLE} onClose={onEnd} />}
        <Result kind={result} value={right} unit={CIRCLE_UNIT} last={last} best={best} sr={sr} zeroLine="Nothing answered" extra={result === 'zero' ? undefined : extra} />
        <SaveNote note={note} />
        {coached && nextLabel !== undefined ? <ResultActions coached next={nextLabel ?? 'Finish'} left={auto} of={AUTO_NEXT} onAgain={again} onNext={onNext} onSkip={onSkipNext} /> : <ResultActions onAgain={again} onDone={onNext} />}
      </Page>
    );
  }

  const { q, status, picked, beat } = state;
  const shown = status !== 'ask';
  const fx = status === 'right' ? 'heard' : status === 'wrong' ? 'wrong' : 'listening';
  const paused = held === 'paused';
  const sr = paused ? 'Paused.' : status === 'right' ? `Right, ${q.answer}. ${right} right.` : status === 'wrong' ? `Not ${picked}. ${q.ask} is ${q.answer}.` : status === 'slow' ? `The answer was ${q.answer}.` : `${q.ask}?`;
  const wheel = (size: number) => <Wheel size={size} hi={shown ? [q.from, q.answer] : [q.from]} arc={shown ? { from: circleIndex(q.from), to: circleIndex(q.answer), dir: q.dir } : undefined} />;
  const tray = (
    <div className={`grid grid-cols-7 ${desk ? 'w-full max-w-(--circle-tray-desk) gap-2' : 'gap-1.25 slim-phone:grid-cols-8 sideways:grid-cols-8'}`} role="group" aria-label="Answers">
      {NATURALS.map((n) => {
        const isAnswer = n === q.answer && shown;
        const mine = n === picked && status === 'wrong';
        const look =
          isAnswer && status === 'right'
            ? 'fx-pop bg-ok text-canvas'
            : isAnswer
              ? 'bg-transparent text-tint-text shadow-[inset_0_0_0_2.5px_var(--tint)]'
              : mine
                ? 'bg-cell2 text-label3 line-through decoration-bad decoration-2'
                : `press ${desk ? 'desk-hover-lift bg-canvas' : 'bg-cell'} text-label shadow-[inset_0_0_0_1px_var(--sep)]`;
        return (
          <button key={n} type="button" disabled={!running || shown} aria-label={n} onClick={() => pick(n)} className={`grid place-items-center rounded-xl font-bold disabled:cursor-default ${desk ? 'h-20 text-title1' : 'h-14 text-title3 slim-phone:col-span-2 slim-phone:nth-5:col-start-2 slim-phone:tiny-phone:h-11 sideways:col-span-2 sideways:nth-5:col-start-2 sideways:h-11'} ${look}`}>
            {n}
          </button>
        );
      })}
    </div>
  );
  const read = (width: number) => (
    <div className="flex flex-col items-end" style={{ width }}>
      <Count value={right} />
      <div className="mt-3 w-full">
        <BestTrack value={right} last={last} best={best} big={desk} newBest={best !== undefined && right > best} />
      </div>
    </div>
  );
  const actions = (
    <DrillActs paused={paused} coached={coached} onPause={pause} onAgain={again} onSkip={onSkipNext} onEnd={onEnd} />
  );

  if (desk) {
    return (
      <Page>
        <SrLive>{sr}</SrLive>
        <Top title={TITLE} clock={mmss(left)} clockLabel={`${left} seconds left`} rail={session?.rail(total ? played / total : 0)} />
        <DeskDrill
          label={q.ask}
          log={fit.wide && <RunLog rows={log} />}
          stage={
            <>
              <div className="relative">
                <h2 key={`q${beat}`} className="leading-none font-bold tracking-tight" style={{ fontSize: 'clamp(72px, min(7vw, 14vh), 140px)' }}>
                  {q.ask}
                </h2>
                <div className="absolute inset-y-0 left-full ml-6 flex items-center">
                  <Verdict fx={fx} beat={beat} big heardAs={picked} />
                </div>
              </div>
              {tray}
            </>
          }
          side={
            <>
              <SideCard className="flex flex-1 flex-col justify-end [&>div]:w-full!">{read(240)}</SideCard>
              <SideCard className="flex justify-center">{wheel(232)}</SideCard>
            </>
          }
        />
        {actions}
      </Page>
    );
  }

  return (
    <Page>
      <SrLive>{sr}</SrLive>
      <Top title={TITLE} clock={mmss(left)} clockLabel={`${left} seconds left`} end={{ label: 'End', onClick: onEnd }} rail={session?.rail(total ? played / total : 0)} />
      <div className={`flex min-h-0 flex-1 flex-col justify-evenly sideways:grid sideways:grid-cols-2 sideways:content-center sideways:items-center sideways:gap-x-6 ${fit.tight ? 'gap-2 py-1' : 'gap-4 py-2 tiny-phone:gap-2 tiny-phone:py-1'}`}>
        <div className={`flex flex-col ${fit.tight ? 'gap-3' : 'gap-5'}`}>
          <div className="flex items-end justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <h2 className={`${fit.type} font-bold whitespace-nowrap`}>{q.ask}</h2>
              <Verdict fx={fx} beat={beat} heardAs={picked} />
            </div>
            {read(fit.read)}
          </div>
          {tray}
        </div>
        <div className="flex justify-center">{wheel(fit.wheel)}</div>
      </div>
      {actions}
    </Page>
  );
}
