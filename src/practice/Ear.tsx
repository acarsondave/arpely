import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowsDownUp, ArrowUp, Microphone, SpeakerHigh } from '../ui/icons';
import { sungRight, useSungNotes } from '../audio/notes';
import { soundProblem } from '../audio/speaker';
import { speakerLagMs } from '../audio/output';
import { playNotes, TONE_SEC, warmNotes } from '../audio/tones';
import { useShortcuts } from '../app/shortcuts';
import type { Outcome } from '../plan/run';
import type { Task } from '../store/model';
import { SrLive } from '../ui/feedback';
import { useDesktop, useDeskStep } from '../ui/media';
import { useSidewaysPhone } from '../ui/orientation';
import { useStopwatch } from './clock';
import { BestTrack, Count, DrillMeter, Verdict } from './drill';
import { firstNote, INTERVALS, nameOf, nextEar, secondNote, shortName, type EarConfig, type EarQuestion, type IntervalId } from '../drills/earQuiz';
import type { SessionBar } from './coachBar';
import { DrillActs } from './drillFoot';
import { DeskDrill, mmss, Page, ResultTop, RunLog, SideCard, Top, type LogRow } from './frame';
import { AUTO_NEXT, Result, ResultActions, SaveNote, useAutoNext, useOnEnd } from './result';

const TITLE = 'Interval ear';
export const EAR_UNIT = 'right';
/** From the first note to the second: long enough to hear the first ring, short enough to hold it in mind. */
const NOTE_GAP_MS = 900;
/** Sung answers wait for the played note to die away, so the mic doesn't hear the guitar as the answer. */
const SING_WAIT_MS = TONE_SEC * 1000 + 150;
/** A question unanswered this long after its notes shows its answer and moves on, counted as missed. */
const SLOW_MS = 8000;
const RIGHT_HOLD_MS = 900;
const MISS_HOLD_MS = 1800;
/** Before the verdict the second note sits at a fixed height, so the picture never gives the interval away. */
const NEUTRAL = 7;

/**
 * Where a question is: `first` (the first note sounds), `second` (the second sounds), `together`
 * (both at once), `ask` (heard, waiting), `sing` (listening for the sung note), then the verdict.
 */
type Status = 'first' | 'second' | 'together' | 'ask' | 'sing' | 'right' | 'wrong' | 'slow';
type State = { q: EarQuestion; status: Status; picked?: string; beat: number };
const OPEN: ReadonlySet<Status> = new Set(['second', 'together', 'ask']);
/** Answered: a resume holds the verdict and doesn't play the question again. */
const ANSWERED: ReadonlySet<Status> = new Set(['right', 'wrong', 'slow']);
const SHOWN: ReadonlySet<Status> = new Set(['right', 'wrong', 'slow']);

/** Two notes as two dots on a pitch axis, a semitone a line; the sounding one ripples. */
export function TwoNotes({ q, sounding, shown, sing, you, big, short }: { q: EarQuestion; sounding: 0 | 1 | 2 | 3; shown: boolean; sing: boolean; you: number | null; big: boolean; short?: boolean }) {
  const H = big ? 260 : short ? 176 : 200;
  // Room for half a dot and its ring past the outer lines, so the lowest and highest notes stay on the card.
  const pad = big ? 44 : 33;
  const step = (H - 2 * pad) / 12;
  const y = (semis: number) => H - pad - semis * step;
  const together = q.way === 'together';
  // The interval shows at its true height once answered; a sung question names it, so it shows at once.
  const gap = shown || sing ? q.semis : NEUTRAL;
  const [firstAt, secondAt] = q.way === 'down' ? [NEUTRAL, 0] : [0, NEUTRAL];
  const [firstTo, secondTo] = q.way === 'down' ? [gap, 0] : [0, gap];
  const x = (n: 1 | 2) => (together ? '50%' : n === 1 ? '30%' : '70%');
  const dot = (n: 1 | 2, at: number, to: number, on: boolean, hollow: boolean) => (
    <span className="ear-dot absolute" style={{ left: x(n), top: y(at), transform: `translate(-50%, calc(-50% + ${y(to) - y(at)}px))` }}>
      {on && <span className="b1-ripple absolute inset-0 rounded-full bg-tint/50" aria-hidden />}
      <span className={`relative grid ${big ? 'size-16' : 'size-12'} place-items-center rounded-full ${hollow ? 'border-[3px] border-dashed border-tint bg-canvas' : on ? 'bg-tint text-on-tint' : 'bg-cell2 text-label2'}`}>
        {!hollow && <SpeakerHigh size={big ? 26 : 20} weight="fill" />}
      </span>
    </span>
  );
  const low = q.low;
  // Any octave of the right note counts, so the voice is drawn folded into the octave the dots span.
  const youAt = you === null ? null : (((you - low) % 12) + 12) % 12;
  return (
    <div className="relative w-full rounded-panel bg-cell card-edge" style={{ height: H }} data-interval={q.id} role="img" aria-label={sing ? 'Sing the second note' : together ? 'Both notes together' : 'First note, then the second'}>
      {Array.from({ length: 13 }, (_, i) => (
        <span key={i} className="absolute inset-x-4 h-px bg-sep" style={{ top: y(i) }} aria-hidden />
      ))}
      {dot(1, firstAt, firstTo, sounding === 1 || sounding === 3, false)}
      {dot(2, secondAt, secondTo, sounding === 2 || sounding === 3, sing && !shown)}
      {sing && youAt !== null && <span className="absolute h-1 w-20 -translate-x-1/2 rounded-full bg-ok" style={{ left: '70%', top: y(youAt) }} aria-hidden />}
    </div>
  );
}

type EarProps = {
  task: Task;
  coached: boolean;
  config: EarConfig;
  /** Whether the mic is live: singing needs it, naming doesn't. */
  byEar: boolean;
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
type Tally = Partial<Record<IntervalId, { right: number; asked: number }>>;

/** Interval ear: two notes play, and the interval between them is named from three chips, or its second note sung. */
export function IntervalEar({ task, coached, config, byEar, nextLabel, session, last, best, onSettle, onNext, onSkipNext, onEnd, note }: EarProps) {
  const desk = useDesktop();
  const sideways = useSidewaysPhone();
  const wide = useDeskStep() >= 2;
  // Singing without a live mic can't be heard: the run names the intervals instead.
  const sing = config.answer === 'sing' && byEar;
  const cfg: EarConfig = sing ? config : { ...config, answer: 'name' };
  const total = task.seconds;
  const [held, setPhase] = useState<Phase>('running');
  const [played, reset] = useStopwatch(held === 'running', total);
  const left = Math.max(0, total - played);
  const over = played >= total;
  const running = held === 'running' && !over;

  const opening = (q: EarQuestion): Status => (q.way === 'together' ? 'together' : 'first');
  const [state, setState] = useState<State>(() => {
    const q = nextEar(cfg, null);
    return { q, status: opening(q), beat: 0 };
  });
  const [right, setRight] = useState(0);
  const [tally, setTally] = useState<Tally>({});
  const [log, setLog] = useState<LogRow[]>([]);
  const [soundError, setSoundError] = useState<string | null>(null);

  const count = (id: IntervalId, ok: boolean) => {
    setTally((t) => ({ ...t, [id]: { right: (t[id]?.right ?? 0) + (ok ? 1 : 0), asked: (t[id]?.asked ?? 0) + 1 } }));
    if (ok) setRight((r) => r + 1);
  };

  // The guitar loads with the drill, and a question's steps time from its sound starting (or failing), so a
  // slow load can't say "second" before the first note rings.
  useEffect(warmNotes, []);
  const [sounded, setSounded] = useState(-1);

  // Each question's notes play when it is asked, and again on a resume; a paused run asks nothing new.
  const { q, status, beat } = state;
  useEffect(() => {
    if (!running || ANSWERED.has(status)) return;
    const notes = q.way === 'together' ? [{ midi: q.low, at: 0 }, { midi: q.low + q.semis, at: 0 }] : sing ? [{ midi: firstNote(q), at: 0 }] : [{ midi: firstNote(q), at: 0 }, { midi: secondNote(q), at: NOTE_GAP_MS / 1000 }];
    // A question left (Again, End, the next one) takes its notes with it, so they never stack.
    let gone = false;
    let stop: (() => void) | undefined;
    playNotes(notes).then(
      (h) => {
        if (gone) h.stop();
        else stop = h.stop;
        setSoundError(null);
        setSounded((s) => Math.max(s, beat));
      },
      (err: unknown) => (setSoundError(soundProblem(err)), setSounded((s) => Math.max(s, beat))),
    );
    return () => {
      gone = true;
      stop?.();
    };
    // Keyed to the question and to pausing: a pause stops the notes (the second one may not have rung
    // yet), and the resume plays the question again from its first note. Not to the clock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat, running]);

  // Time on the open question, paused time left out, so a pause doesn't hand the player more of it.
  const waited = useRef(0);
  // The question's steps, then the verdict's hold, then the next question. Timers only run while
  // the clock does, so a pause freezes the question where it is.
  useEffect(() => {
    if (!running) return;
    const after = (ms: number, to: (s: State) => State) => {
      const id = setTimeout(() => setState(to), ms);
      return () => clearTimeout(id);
    };
    if (status === 'first') {
      if (sounded !== beat) return;
      waited.current = 0;
      return after(sing ? SING_WAIT_MS + speakerLagMs() : NOTE_GAP_MS, (s) => ({ ...s, status: sing ? 'sing' : 'second' }));
    }
    if (status === 'second' || status === 'together') {
      if (sounded !== beat) return;
      waited.current = 0;
      return after(TONE_SEC * 1000, (s) => ({ ...s, status: 'ask' }));
    }
    if (status === 'ask' || status === 'sing') {
      const from = performance.now();
      const id = setTimeout(() => {
        // Counted here, once, not inside the updater (which React may run twice).
        count(q.id, false);
        setState((s) => ({ ...s, status: 'slow' }));
      }, Math.max(0, SLOW_MS - waited.current));
      return () => {
        clearTimeout(id);
        waited.current += performance.now() - from;
      };
    }
    return after(status === 'right' ? RIGHT_HOLD_MS : MISS_HOLD_MS, (s) => {
      const nq = nextEar(cfg, s.q);
      return { q: nq, status: opening(nq), beat: s.beat + 1 };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, status, beat, sounded]);

  // A double tap or two sung notes before a re-render would both pass the guards: one answer per question.
  const answered = useRef(-1);
  const answer = (picked: string, ok: boolean) => {
    if (answered.current === beat) return;
    answered.current = beat;
    setLog((l) => [{ left, chord: picked, ok }, ...l]);
    count(q.id, ok);
    setState((s) => ({ ...s, status: ok ? 'right' : 'wrong', picked }));
  };
  const name = (id: IntervalId) => {
    if (!running || !OPEN.has(status)) return;
    answer(id, id === q.id);
  };
  const you = useSungNotes(sing && running && status === 'sing', firstNote(q), (sung) => {
    const first = firstNote(q);
    const semis = q.way === 'down' ? -q.semis : q.semis;
    answer(shortName(q.way === 'down' ? first - sung : sung - first), sungRight(first, semis, sung));
  });

  const asked = Object.values(tally).reduce((n, t) => n + (t?.asked ?? 0), 0);
  // A minute of questions left to run out is nothing answered, even though each one was asked.
  const result = log.length === 0 ? 'zero' : best === undefined ? 'first' : right > best ? 'best' : 'normal';
  useOnEnd(over, () => {
    onSettle('done', total, result === 'zero' ? undefined : { value: right, unit: EAR_UNIT, best: result === 'best' });
  });

  const [auto, restartAuto] = useAutoNext(coached && over && !note, onNext);

  const pause = () => {
    // A pause mid-question rewinds it to the first note, which is where the resume plays it from.
    if (held === 'running') setState((s) => (s.status === 'second' ? { ...s, status: 'first' } : s));
    setPhase((p) => (p === 'running' ? 'paused' : 'running'));
  };
  const again = () => {
    reset();
    setRight(0);
    setTally({});
    setLog([]);
    restartAuto();
    setPhase('running');
    setState((s) => {
      const nq = nextEar(cfg, s.q);
      return { q: nq, status: opening(nq), beat: s.beat + 1 };
    });
  };
  const skip = coached ? { s: onSkipNext } : {};
  useShortcuts(over ? { a: again, Enter: onNext, Escape: session?.exit ?? onEnd, ...skip } : { Space: pause, Escape: onEnd, ...skip }, { modal: false });

  if (over) {
    const rows = INTERVALS.flatMap(({ id }) => {
      const t = tally[id];
      return t ? [{ id, ...t }] : [];
    });
    const sr = result === 'zero' ? 'Nothing answered.' : `${right} right of ${asked}.${result === 'best' ? ` New best, up from ${best}.` : ''}`;
    const extra = (
      <ul className="flex w-full flex-col gap-2" aria-label="By interval">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center gap-3" aria-label={`${r.id}: ${r.right} of ${r.asked}`}>
            <span className="w-10 text-title3 font-bold">{r.id}</span>
            <span className="flex flex-1 gap-1" aria-hidden>
              {Array.from({ length: r.asked }, (_, i) => (
                <span key={i} className={`h-3 flex-1 rounded-full ${i < r.right ? 'bg-ok' : 'bg-bad/40'}`} />
              ))}
            </span>
            <span className="num w-10 text-right text-callout font-semibold text-label2" aria-hidden>
              {r.right}/{r.asked}
            </span>
          </li>
        ))}
      </ul>
    );
    return (
      <Page>
        {session ? session.top : <ResultTop title={TITLE} onClose={onEnd} />}
        <Result kind={result} value={right} unit={EAR_UNIT} last={last} best={best} sr={sr} zeroLine="Nothing answered" extra={result === 'zero' ? undefined : extra} />
        <SaveNote note={note} />
        {coached && nextLabel !== undefined ? <ResultActions coached next={nextLabel ?? 'Finish'} left={auto} of={AUTO_NEXT} onAgain={again} onNext={onNext} onSkip={onSkipNext} /> : <ResultActions onAgain={again} onDone={onNext} />}
      </Page>
    );
  }

  const shown = SHOWN.has(status);
  const fx = status === 'right' ? 'heard' : status === 'wrong' ? 'wrong' : 'listening';
  const paused = held === 'paused';
  const full = nameOf(q.id).toLowerCase();
  const aFull = `${/^[aeiou]/.test(full) ? 'an' : 'a'} ${full}`;
  const sr = paused
    ? 'Paused.'
    : status === 'first'
      ? 'Playing the first note.'
      : status === 'sing'
        ? `Listening. Sing the ${full} ${q.way}.`
        : status === 'right'
          ? `Right, ${full}. ${right} right.`
          : status === 'wrong'
            ? `Not ${state.picked}. It was ${aFull}.`
            : status === 'slow'
              ? `It was ${aFull}.`
              : 'Which interval?';
  const sounding: 0 | 1 | 2 | 3 = status === 'first' ? 1 : status === 'second' ? 2 : status === 'together' ? 3 : 0;
  const WayIcon = sing ? Microphone : q.way === 'together' ? ArrowsDownUp : q.way === 'down' ? ArrowDown : ArrowUp;
  const head = (big: boolean) => (
    <div className="flex min-w-0 items-center gap-3">
      <span className={`grid ${big ? 'size-20' : 'size-12'} shrink-0 place-items-center rounded-full ${sing ? 'bg-ok/15 text-ok' : 'bg-cell2 text-label'}`} aria-hidden>
        <WayIcon size={big ? 38 : 24} weight={sing ? 'fill' : 'bold'} />
      </span>
      <Verdict fx={fx} beat={beat} big={big} heardAs={state.picked} />
    </div>
  );
  const chips = !sing && status !== 'first' && (
    <div className={`grid grid-cols-3 gap-2 ${desk ? 'h-20' : ''}`} role="group" aria-label="Interval">
      {INTERVALS.filter((i) => cfg.intervals.includes(i.id)).map(({ id, name: label }) => {
        const isAnswer = id === q.id && shown;
        const mine = id === state.picked && status === 'wrong';
        const look =
          isAnswer && status === 'right'
            ? 'fx-pop bg-ok text-canvas'
            : isAnswer
              ? 'text-tint-text shadow-[inset_0_0_0_2.5px_var(--tint)]'
              : mine
                ? 'bg-cell2 text-label3 line-through decoration-bad decoration-2'
                : `press ${desk ? 'desk-hover-lift bg-canvas' : 'bg-cell'} text-label shadow-[inset_0_0_0_1px_var(--sep)]`;
        return (
          <button key={id} type="button" aria-label={label} disabled={!running || !OPEN.has(status)} onClick={() => name(id)} className={`grid place-items-center rounded-xl font-bold disabled:cursor-default ${desk ? 'h-20 text-title1' : 'h-14 text-title3'} ${look}`}>
            {id}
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
  const notes = <TwoNotes q={q} sounding={sounding} shown={shown} sing={sing} you={you} big={desk} short={sideways} />;
  const trouble = soundError && <p role="alert" className="text-center text-footnote text-bad">{soundError}</p>;
  const actions = (
    <DrillActs paused={paused} coached={coached} onPause={pause} onAgain={again} onSkip={onSkipNext} onEnd={onEnd} />
  );

  if (desk) {
    return (
      <Page>
        <SrLive>{sr}</SrLive>
        <Top title={TITLE} clock={mmss(left)} clockLabel={`${left} seconds left`} rail={session?.rail(total ? played / total : 0)} />
        <DeskDrill
          label="Interval"
          log={wide && <RunLog rows={log} />}
          stage={
            <div className="flex w-full max-w-(--ear-stage-desk) flex-col gap-6">
              <div className="flex h-20 items-center">{head(true)}</div>
              {notes}
              {chips || <div className="h-20" aria-hidden />}
              {trouble}
            </div>
          }
          side={
            <>
              <SideCard className="flex flex-1 flex-col justify-end [&>div]:w-full!">{read(240)}</SideCard>
              {sing && (
                <SideCard label="Input level">
                  <DrillMeter fx={fx} big />
                </SideCard>
              )}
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
      <div className="flex min-h-0 flex-1 flex-col justify-evenly gap-4 py-2 sideways:grid sideways:grid-cols-2 sideways:content-center sideways:items-center sideways:gap-x-6">
        <div className="flex items-center justify-between gap-3">
          {head(false)}
          {read(120)}
        </div>
        <div className="sideways:col-start-2 sideways:row-start-1 sideways:row-span-3">{notes}</div>
        {sing && (
          <div className="h-6">
            <DrillMeter fx={fx} />
          </div>
        )}
        {chips}
        {trouble}
      </div>
      {actions}
    </Page>
  );
}
