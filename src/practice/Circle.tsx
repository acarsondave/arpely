import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useShortcuts } from '../app/shortcuts';
import type { Outcome } from '../plan/run';
import type { Task } from '../store/model';
import { SrLive } from '../ui/feedback';
import { useDesktop, useDeskStep } from '../ui/media';
import { askOf, isRight, question, spoken, STAGES, type Question } from '../drills/circleQuiz';
import { Run, type Memory, type Recall } from '../drills/recall';
import { keepCircle, readCircle } from '../store/circleRecall';
import { AskedWheel, type Asked } from './AskedWheel';
import { useCircleSize } from './circleFit';
import { CirclePad } from './CirclePad';
import { useStopwatch } from './clock';
import { BestTrack, Count } from './drill';
import type { SessionBar } from './coachBar';
import { DrillActs } from './drillFoot';
import { DeskDrill, mmss, Page, ResultTop, RunLog, SideCard, Top, type LogRow } from './frame';
import { MissedList } from './MissedList';
import { AUTO_NEXT, Result, ResultActions, SaveNote, useAutoNext, useOnEnd } from './result';

const TITLE = 'Note circle';
/** Not "right": those scores came from an easier circle, with the names printed and no sharps, and stay out of this one's best. */
export const CIRCLE_UNIT = 'named';
/** A question unanswered this long shows its answer and counts as missed: long enough to count round in your head. */
const SLOW_MS = 12_000;
/** How long an answer stays: a right one is a glance at its place, a miss needs reading. */
const RIGHT_HOLD_MS = 800;
const MISS_HOLD_MS = 2200;
const LATE_KEY_MS = 1000;

type State = Asked & { beat: number };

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

/** Note circle: one note is named, the rest of the circle is blank, and the player names the note asked for. */
export function NoteCircle(props: CircleProps) {
  const [recall, setRecall] = useState<Recall | null>(null);
  useEffect(() => {
    let gone = false;
    readCircle()
      .catch((err: unknown) => {
        console.warn('What is remembered of the note circle could not be read; starting fresh.', err);
        return {};
      })
      .then((r) => { if (!gone) setRecall(r); });
    return () => {
      gone = true;
    };
  }, []);
  return recall ? <CircleRun {...props} recall={recall} /> : <Page>{null}</Page>;
}

function CircleRun({ task, coached, nextLabel, session, last, best, onSettle, onNext, onSkipNext, onEnd, note, recall }: CircleProps & { recall: Recall }) {
  const desk = useDesktop();
  const wide = useDeskStep() >= 2;
  const size = useCircleSize();
  const total = task.seconds;
  const [held, setHeld] = useState<'running' | 'paused'>('running');
  const [played, reset] = useStopwatch(held === 'running', total);
  const left = Math.max(0, total - played);
  const over = played >= total;
  const running = held === 'running' && !over;

  const known = useRef(recall);
  const [first] = useState(() => new Run(STAGES, recall, Date.now()));
  const run = useRef(first);
  const [state, setState] = useState<State>(() => ({ q: question(first.current), status: 'ask', beat: 0 }));
  const [right, setRight] = useState(0);
  const [answered, setAnswered] = useState(0);
  const [missed, setMissed] = useState<Question[]>([]);
  /** Every answer given, newest first, for the desktop's session log. */
  const [log, setLog] = useState<LogRow[]>([]);
  /** How long the question or its answer has been up, less any pause, and since when it has been counting. */
  const up = useRef({ ms: 0, since: 0 });
  const endedAt = useRef(0);

  const ask = () => setState((s) => ({ q: question(run.current.current), status: 'ask', beat: s.beat + 1 }));

  /** Each answer is kept as it lands, so a skip or a closed tab still remembers what was missed. */
  const settle = (ok: boolean) => {
    const { q } = state;
    const memory: Memory | null = run.current.answer(ok, up.current.ms + performance.now() - up.current.since > q.slowMs, Date.now());
    if (memory) {
      known.current = { ...known.current, [q.id]: memory };
      keepCircle(q.id, memory).catch((err: unknown) => console.warn('A note circle answer was not remembered.', err));
    }
    if (!ok) setMissed((m) => [...m, q]);
  };
  const tooSlow = useEffectEvent(() => {
    settle(false);
    setState((s) => ({ ...s, status: 'slow' }));
  });
  const next = useEffectEvent(ask);

  useEffect(() => {
    up.current.ms = 0;
  }, [state.status, state.beat]);
  // Both waits only run while the clock does: a pause freezes the question, and Resume gives it the time it had left.
  useEffect(() => {
    if (!running) return;
    const shown = up.current;
    shown.since = performance.now();
    const limit = state.status === 'ask' ? SLOW_MS : state.status === 'right' ? RIGHT_HOLD_MS : MISS_HOLD_MS;
    const id = setTimeout(state.status === 'ask' ? tooSlow : next, Math.max(0, limit - shown.ms));
    return () => {
      clearTimeout(id);
      shown.ms += performance.now() - shown.since;
    };
  }, [running, state.status, state.beat]);

  const pick = (said: string) => {
    if (!running || state.status !== 'ask') return;
    const ok = isRight(state.q, said);
    settle(ok);
    setAnswered((a) => a + 1);
    setLog((l) => [{ left, chord: said, ok }, ...l]);
    if (ok) setRight((r) => r + 1);
    setState((s) => ({ ...s, status: ok ? 'right' : 'wrong', picked: said }));
  };

  const result = answered === 0 ? 'zero' : best === undefined ? 'first' : right > best ? 'best' : 'normal';
  useOnEnd(over, () => {
    endedAt.current = performance.now();
    onSettle('done', total, result === 'zero' ? undefined : { value: right, unit: CIRCLE_UNIT, best: result === 'best' });
  });

  const [auto, restartAuto] = useAutoNext(coached && over && !note, onNext);

  const pause = () => setHeld((h) => (h === 'running' ? 'paused' : 'running'));
  const again = () => {
    reset();
    setRight(0);
    setAnswered(0);
    setMissed([]);
    setLog([]);
    restartAuto();
    setHeld('running');
    run.current = new Run(STAGES, known.current, Date.now());
    ask();
  };
  // A is a note until the clock runs out: one typed on the last beat is an answer come late, not a wish to start over.
  const againKey = () => performance.now() - endedAt.current > LATE_KEY_MS && again();
  const skip = coached ? { s: onSkipNext } : {};
  useShortcuts(over ? { a: againKey, Enter: onNext, Escape: session?.exit ?? onEnd, ...skip } : { Space: pause, Escape: onEnd, ...skip }, { modal: false });

  if (over) {
    // A question missed twice is one thing to learn, listed once.
    const list = missed.filter((m, i) => missed.findIndex((o) => o.id === m.id) === i).map((m) => ({ ask: askOf(m), answer: m.answer }));
    const sr = result === 'zero' ? 'Nothing answered.' : `${right} named.${list.length ? ` Missed ${list.length}.` : ''}${result === 'best' ? ` New best, up from ${best}.` : ''}`;
    return (
      <Page>
        {session ? session.top : <ResultTop title={TITLE} onClose={onEnd} />}
        <Result kind={result} value={right} unit={CIRCLE_UNIT} last={last} best={best} sr={sr} zeroLine="Nothing answered" extra={result === 'zero' || !list.length ? undefined : <MissedList rows={list} />} />
        <SaveNote note={note} />
        {coached && nextLabel !== undefined ? <ResultActions coached next={nextLabel ?? 'Finish'} left={auto} of={AUTO_NEXT} onAgain={again} onNext={onNext} onSkip={onSkipNext} /> : <ResultActions onAgain={again} onDone={onNext} />}
      </Page>
    );
  }

  const { q, status, picked, beat } = state;
  const paused = held === 'paused';
  const sr = paused ? 'Paused.' : status === 'right' ? `Right, ${q.answer}. ${right} named.` : status === 'ask' ? `${askOf(q)}?` : `${status === 'wrong' ? `Not ${picked}. ` : ''}${askOf(q)} is ${q.answer}.`;
  const wheel = <AskedWheel size={size} q={q} beat={beat} status={status} picked={picked} />;
  const pad = <CirclePad key={beat} open={running && status === 'ask'} none={q.id.startsWith('gap')} picked={picked} right={status === 'right'} onPick={pick} />;
  const track = <BestTrack value={right} last={last} best={best} big={desk} newBest={best !== undefined && right > best} />;
  const actions = <DrillActs paused={paused} coached={coached} onPause={pause} onAgain={again} onSkip={onSkipNext} onEnd={onEnd} />;
  const top = { title: TITLE, clock: mmss(left), clockLabel: `${left} seconds left`, rail: session?.rail(total ? played / total : 0) };

  if (desk) {
    return (
      <Page>
        <SrLive>{spoken(sr)}</SrLive>
        <Top {...top} />
        <DeskDrill
          label={TITLE}
          log={wide && <RunLog rows={log} />}
          stage={<>{wheel}{pad}</>}
          side={
            <SideCard className="flex flex-1 flex-col items-end justify-center gap-3">
              <Count value={right} />
              {track}
            </SideCard>
          }
        />
        {actions}
      </Page>
    );
  }
  return (
    <Page>
      <SrLive>{spoken(sr)}</SrLive>
      <Top {...top} end={{ label: 'End', onClick: onEnd }} />
      <div className="grid min-h-0 flex-1 content-evenly justify-items-center gap-3 py-2 tiny-phone:gap-1 tiny-phone:py-1 sideways:grid-cols-[auto_1fr] sideways:items-center sideways:gap-x-8">
        <div className="flex w-full items-center gap-4 sideways:col-start-2">
          <Count value={right} />
          <div className="min-w-0 flex-1 pt-5">{track}</div>
        </div>
        <div className="sideways:col-start-1 sideways:row-span-2 sideways:row-start-1">{wheel}</div>
        {pad}
      </div>
      {actions}
    </Page>
  );
}
