import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { CaretRight, SpeakerHigh } from '../ui/icons';
import { useDrillRecord } from '../audio/drillRecord';
import { playedUp, type GuitarPitch } from '../app/guitarPitch';
import { useHeardChord } from '../audio/heardChord';
import { soundProblem } from '../audio/speaker';
import { CHORD_GAP_SEC, CHORD_SEC, playChords, warmNotes } from '../audio/tones';
import { useShortcuts } from '../app/shortcuts';
import type { Outcome } from '../plan/run';
import type { Task } from '../store/model';
import { SrLive } from '../ui/feedback';
import { useDesktop } from '../ui/media';
import { useStopwatch } from './clock';
import { BestTrack, Count } from './drill';
import { Said } from './playbackParts';
import type { SessionBar } from './coachBar';
import { DrillActs } from './drillFoot';
import { mmss, Page, ResultTop, Top } from './frame';
import { AGAIN_AFTER, answerStep, nextQuestion, voicing, type Again, type QuizKind, type QuizStanding, type Question } from '../drills/chordQuiz';
import { MissedList } from './MissedList';
import { AUTO_NEXT, Result, ResultActions, SaveNote, useAutoNext, useOnEnd } from './result';

export const QUIZ_UNIT = 'right';
const TITLE = 'Ear quiz';
const LABEL: Record<QuizKind, string> = { chordtype: 'Chord type', nextchord: 'Next chord' };
/** A right answer's verdict holds this long, then the next question plays. */
const RIGHT_HOLD_MS = 1000;
/** A wrong one holds longer, while the right answer rings again. */
const WRONG_HOLD_MS = 2600;
/** The mic opens once the speaker's last chord has faded, so the app isn't heard as the player. */
const LISTEN_AFTER_MS = 300;

type Status = 'ask' | 'right' | 'wrong';
/** How an answer came in: a key press gets no motion, it's repeated fast and the eye is on the keys. */
type How = 'tap' | 'play' | 'key';
/** The question on screen, its state, the answer picked and how, and `beat`, bumped on every play of it. */
type State = { q: Question; status: Status; picked?: string; by?: How; beat: number; n: number };
/** A miss as the result lists it: what was played, and what it was. */
type Miss = { item: string; ask: string; answer: string };

type QuizProps = {
  task: Task;
  kind: QuizKind;
  coached: boolean;
  standing: QuizStanding;
  onStanding: (s: QuizStanding) => void;
  /** The chords the player knows: next chord asks about these. */
  known: readonly string[] | null;
  /** A live mic: a next-chord answer can then be played as well as tapped. */
  byEar: boolean;
  pitch: GuitarPitch;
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

/** Ear quiz: a chord or a short progression plays on the guitar sound, and the player names it. */
export function EarQuiz({ task, kind, coached, standing: kept, onStanding, known, byEar, pitch, nextLabel, session, last, best, onSettle, onNext, onSkipNext, onEnd, note }: QuizProps) {
  const up = playedUp(pitch);
  const desk = useDesktop();
  const total = task.seconds;
  const [held, setPhase] = useState<Phase>('running');
  const [played, reset] = useStopwatch(held === 'running', total);
  const left = Math.max(0, total - played);
  const over = played >= total;
  const running = held === 'running' && !over;
  const [epoch, setEpoch] = useState(0);

  const [standing, setStanding] = useState(kept);
  const wrongs = useRef(0);
  const again = useRef<Again[]>([]);
  // Set the moment an answer lands, so a tap and a heard chord in the same tick count once.
  const answered = useRef(false);
  /** The next question, drawn outside any state updater: drawing consumes a queued missed item. */
  const ask = (s: QuizStanding, n: number, lastItem: string | null, beat: number): State => {
    const r = nextQuestion(kind, s, known, n, again.current, lastItem);
    again.current = r.again;
    answered.current = false;
    return { q: r.q, status: 'ask', beat, n };
  };
  const [state, setState] = useState<State>(() => ({ q: nextQuestion(kind, kept, known, 0, [], null).q, status: 'ask', beat: 0, n: 0 }));
  const [right, setRight] = useState(0);
  /** What was missed this take, in order, once each: the result lists them. */
  const [missed, setMissed] = useState<Miss[]>([]);
  /** The beat whose sound has finished: the mic opens only then, never before the speaker has played. */
  const [quietBeat, setQuietBeat] = useState(-1);
  /** The beat whose sound has started: a wrong answer's pulse waits for the right chord to actually ring. */
  const [soundBeat, setSoundBeat] = useState(-1);
  const [soundError, setSoundError] = useState<{ beat: number; text: string } | null>(null);

  const record = useDrillRecord(`${task.id}|${kind}`, epoch, over);
  useEffect(() => {
    if (!running) return;
    record.start(() => ({ kind, targets: [], pool: [], capo: null, settings: { gapSec: CHORD_GAP_SEC, againAfter: AGAIN_AFTER } }), { key: `${task.id}|${kind}`, epoch });
  }, [running, record, task.id, kind, epoch]);

  useEffect(warmNotes, []);

  const { q, status, beat } = state;
  // The question plays when asked, on Replay (a new beat), and again after a wrong answer so the right one is heard.
  useEffect(() => {
    if (!running || status === 'right') return;
    record.log?.mark(status === 'wrong' ? 'replay-right' : 'ask', q.play.join(' '));
    let gone = false;
    let stop: (() => void) | undefined;
    const done = (q.play.length - 1) * CHORD_GAP_SEC * 1000 + CHORD_SEC * 1000;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // A chord with no shape throws in voicing; inside the promise it lands in the error path, not a crash.
    Promise.resolve()
      .then(() => playChords(q.play.map(voicing), up))
      .then(
        (h) => {
          if (gone) return h.stop();
          stop = h.stop;
          setSoundBeat(beat);
          timer = setTimeout(() => setQuietBeat(beat), done + LISTEN_AFTER_MS);
        },
        (err: unknown) => {
          if (gone) return;
          setSoundError({ beat, text: soundProblem(err) });
          setQuietBeat(beat);
          record.log?.mark('sound-error', err instanceof Error ? err.message : undefined);
        },
      );
    return () => {
      gone = true;
      stop?.();
      clearTimeout(timer);
      setQuietBeat(-1); // A new capo or tuning plays this beat again, so the mic closes for it.
    };
  }, [beat, running, status, q, record, up]);
  const sounding = running && status === 'ask' && quietBeat !== beat;
  const soundNote = soundError && soundError.beat === beat ? soundError.text : null;

  // A verdict holds, then the next question; a missed item is queued to come back a few questions on.
  const advance = useEffectEvent(() => setState(ask(standing, state.n + 1, state.q.item, state.beat + 1)));
  useEffect(() => {
    if (!running || status === 'ask') return;
    const id = setTimeout(advance, status === 'right' ? RIGHT_HOLD_MS : WRONG_HOLD_MS);
    return () => clearTimeout(id);
  }, [running, status, beat]);

  const answer = (a: string, how: How) => {
    if (!running || status !== 'ask' || answered.current) return;
    answered.current = true;
    const ok = a === q.right;
    record.log?.mark(ok ? 'right' : 'wrong', `${q.item} ${a} ${how}`);
    const r = answerStep(standing, kind, wrongs.current, q.item, ok);
    wrongs.current = r.wrongs;
    if (!ok) again.current = [...again.current.filter((x) => x.item !== q.item), { item: q.item, due: state.n + 1 + AGAIN_AFTER }];
    if (ok) setRight((n) => n + 1);
    else setMissed((m) => (m.some((x) => x.item === q.item) ? m : [...m, { item: q.item, ask: kind === 'chordtype' ? q.item : `After ${q.play.slice(0, -1).join(' → ')}`, answer: q.right }]));
    setStanding(r.standing);
    // Kept on every answer, so a skip, a closed tab or a crash mid-round still remembers what was missed.
    onStanding(r.standing);
    setState((s) => ({ ...s, status: ok ? 'right' : 'wrong', picked: a, by: how, beat: ok ? s.beat : s.beat + 1 }));
  };
  // Played answers: only a chord can be played, so only next chord listens, and only once the speaker is quiet.
  useHeardChord(byEar && kind === 'nextchord' && running && status === 'ask' && !sounding, q.answers, pitch, (c) => answer(c, 'play'));

  const result = right === 0 ? 'zero' : best === undefined ? 'first' : right > best ? 'best' : 'normal';
  useOnEnd(over, () => {
    onSettle('done', total, result === 'zero' ? undefined : { value: right, unit: QUIZ_UNIT, best: result === 'best' });
  });
  const [auto, restartAuto] = useAutoNext(coached && over && !note, onNext);

  const replay = () => {
    if (!running || status !== 'ask') return;
    record.log?.mark('replay');
    setState((s) => ({ ...s, beat: s.beat + 1 }));
  };
  const leave = onEnd;
  // A resume plays the question again on a new beat, so the mic stays closed until that play has finished too.
  const pause = () => {
    if (held === 'paused' && status === 'ask') setState((s) => ({ ...s, beat: s.beat + 1 }));
    setPhase((p) => (p === 'running' ? 'paused' : 'running'));
  };
  const restart = () => {
    reset();
    setRight(0);
    setMissed([]);
    wrongs.current = 0;
    again.current = [];
    setEpoch((e) => e + 1);
    restartAuto();
    setPhase('running');
    setState(ask(standing, 0, null, state.beat + 1));
  };
  const skip = coached ? { s: onSkipNext } : {};
  const keys = Object.fromEntries(q.answers.map((a, i) => [String(i + 1), () => answer(a, 'key')]));
  useShortcuts(over ? { a: restart, Enter: onNext, Escape: session?.exit ?? onEnd, ...skip } : { Space: pause, r: replay, Escape: leave, ...keys, ...skip }, { modal: false });

  if (over) {
    const sr = `${result === 'zero' ? 'No right answers.' : `${right} right.${result === 'best' ? ' New best.' : ''}`}${missed.length ? ` Missed: ${missed.map((m) => `${m.ask}, it was ${m.answer}`).join('; ')}.` : ''}`;
    // What was played, then what it was; a long progression truncates at 320.
    const missedList = missed.length ? <MissedList rows={missed} /> : undefined;
    return (
      <Page>
        {session ? session.top : <ResultTop title={TITLE} onClose={onEnd} />}
        <Result kind={result} value={right} unit={QUIZ_UNIT} last={last} best={best} sr={sr} zeroLine="No right answers" extra={missedList} />
        <SaveNote note={note} />
        {coached && nextLabel !== undefined ? <ResultActions coached next={nextLabel ?? 'Finish'} left={auto} of={AUTO_NEXT} onAgain={restart} onNext={onNext} onSkip={onSkipNext} /> : <ResultActions onAgain={restart} onDone={onNext} />}
      </Page>
    );
  }

  const paused = held === 'paused';
  // Answers and Replay sit out a verdict, a pause and the take's end alike.
  const inert = !running || status !== 'ask';
  const asking = kind === 'chordtype' ? 'Major or minor?' : `${q.play.slice(0, -1).join(', ')}, then which chord?`;
  const sr = paused ? 'Paused.' : status === 'ask' && soundNote ? soundNote : status === 'right' ? `Right, ${q.right}.` : status === 'wrong' ? `It was ${q.right}.` : asking;
  const ring = (size: string, icon: number) => (
    <span className={`relative grid ${size} shrink-0 place-items-center rounded-full bg-tint text-on-tint`}>
      {sounding && <span className="b1-ripple absolute inset-0 rounded-full bg-tint/45" aria-hidden />}
      <SpeakerHigh size={icon} weight="fill" className="relative" aria-hidden />
    </span>
  );
  const answers = q.answers;
  // Three chords at 320 don't fit at display size, so a progression steps down a size on a phone.
  const long = q.play.length > 2 && !desk;
  return (
    <Page>
      <SrLive>{sr}</SrLive>
      <Top title={TITLE} capo={byEar && kind === 'nextchord'} clock={mmss(left)} clockLabel={`${left} seconds left`} end={desk ? undefined : { label: 'End', onClick: leave }} rail={session?.rail(total ? played / total : 0)} />
      <div className="mx-auto flex min-h-0 w-full flex-1 flex-col justify-evenly gap-4 py-2 sideways:grid sideways:grid-cols-2 sideways:content-center sideways:items-center sideways:gap-x-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col items-start gap-3">
            <span className="inline-flex h-8 items-center rounded-full bg-cell2 px-3 text-subhead font-semibold text-label2">{LABEL[kind]}</span>
            <div className="flex h-10 items-center">
              {status === 'right' ? <Said kind="ok" still={state.by === 'key'}>{q.right}</Said> : status === 'wrong' ? <Said kind="miss" still={state.by === 'key'}>It was {q.right}</Said> : soundNote ? <Said kind="miss">{soundNote}</Said> : null}
            </div>
          </div>
          <div className="flex w-30 flex-col items-end">
            <Count value={right} />
            <div className="mt-3 w-full">
              <BestTrack value={right} last={last} best={best} newBest={best !== undefined && right > best} />
            </div>
          </div>
        </div>
        <div className="contents sideways:flex sideways:flex-col sideways:gap-4 flat-phone:gap-3">
          <button type="button" onClick={replay} aria-disabled={inert || undefined} className={`${inert ? '' : 'press'} flex h-44 sideways:h-28 flat-phone:h-22 w-full items-center justify-center rounded-panel bg-cell aria-disabled:cursor-default`} aria-label="Play it again" aria-keyshortcuts="R">
            {kind === 'nextchord' ? (
              <span className={`flex items-center font-bold ${long ? 'gap-2 text-title1' : 'gap-4 text-display-s'}`}>
                {q.play.slice(0, -1).map((c, i) => (
                  <span key={i} className={`flex items-center ${long ? 'gap-2' : 'gap-4'}`}>
                    {c}
                    <span className="text-label3">
                      <CaretRight size={long ? 24 : 32} weight="bold" aria-hidden />
                    </span>
                  </span>
                ))}
                {long ? ring('size-16', 28) : ring('size-20 flat-phone:size-16', 34)}
              </span>
            ) : (
              ring('size-24 sideways:size-20 flat-phone:size-16', 40)
            )}
          </button>
          <div className={`grid gap-2 ${answers.length === 2 ? 'grid-cols-2' : answers.length === 3 ? 'grid-cols-3' : 'grid-cols-4'}`} role="group" aria-label="Answer">
            {answers.map((a, i) => {
              const isRight = a === q.right && status !== 'ask';
              const isMine = a === state.picked && status === 'wrong';
              // The pulse marks the right answer as its chord rings again, so it starts with that sound.
              const pulse = state.by !== 'key' && soundBeat === beat ? 'fx-replay' : '';
              const look =
                isRight && status === 'right'
                  ? `${state.by === 'key' ? '' : 'fx-pop'} bg-ok text-canvas`
                  : isRight
                    ? `${pulse} text-tint-text shadow-[inset_0_0_0_2.5px_var(--tint)]`
                    : isMine
                      ? 'bg-cell2 text-label2 line-through decoration-bad decoration-2'
                      : `${inert ? '' : `press ${desk ? 'desk-hover-lift' : ''}`} bg-cell text-label shadow-[inset_0_0_0_1px_var(--sep)]`;
              // aria-disabled, not disabled, so focus stays on the answer through its verdict.
              return (
                <button key={a} type="button" aria-keyshortcuts={String(i + 1)} aria-disabled={inert || undefined} onClick={() => answer(a, 'tap')} className={`grid h-16 place-items-center rounded-xl text-title3 font-bold aria-disabled:cursor-default ${look}`}>
                  {a}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <DrillActs paused={paused} coached={coached} onPause={pause} onAgain={restart} onSkip={onSkipNext} onEnd={leave} />
    </Page>
  );
}
