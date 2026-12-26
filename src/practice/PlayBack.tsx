import { useEffect, useRef, useState } from 'react';
import { CaretRight, Eye, SpeakerHigh } from '../ui/icons';
import { useDrillRecord } from '../audio/drillRecord';
import { showFixturePhrase, useHeardNotes } from '../audio/notes';
import { soundProblem } from '../audio/speaker';
import { speakerLagMs } from '../audio/output';
import { playNotes, TONE_SEC, warmNotes } from '../audio/tones';
import { useShortcuts } from '../app/shortcuts';
import { playedUp, useGuitarPitch } from '../app/guitarPitch';
import type { Outcome } from '../plan/run';
import type { Task } from '../store/model';
import { SrLive } from '../ui/feedback';
import { useDesktop, useMedia } from '../ui/media';
import { useStopwatch } from './clock';
import { BestTrack, Count, DrillMeter } from './drill';
import { noteName } from '../drills/finderQuiz';
import { PhraseRow, Said, Streak, type Slot } from './playbackParts';
import { ShowNeck } from './ShowNeck';
import type { SessionBar } from './coachBar';
import { DrillActs, Foot } from './drillFoot';
import { Act, mmss, Page, ResultTop, Top } from './frame';
import { CLEAN_TO_RAISE, firstToPlay, judge, LEVELS, makePhrase, offBy, step, worseOff, type Level, type Off, type Standing } from '../drills/playbackQuiz';
import { AUTO_NEXT, Result, ResultActions, SaveNote, useAutoNext, useOnEnd } from './result';

const TITLE = 'Play it back';
export const PLAYBACK_UNIT = 'phrases';
/** Seconds between the phrase's notes: apart enough to hear each, close enough to hear a line. */
const NOTE_GAP_SEC = 0.6;
/** The last note rings out before the mic opens, so the guitar on the speaker isn't heard as the player. */
const LISTEN_AFTER_MS = TONE_SEC * 1000 + 150;
/** A clean phrase's verdict holds this long, then the next phrase plays. */
const RIGHT_HOLD_MS = 1200;

/**
 * Where the phrase on screen is: being played to the player, the player's turn (`at` the next note), got,
 * a near or plain miss (`heard` the note that ended it), or shown on the neck. `lv` is the level it was dealt
 * on: it grades and draws the phrase even if the standing moves under it. `retry`: a miss already counted it.
 * `off`: the furthest off-pitch note credited on this try, named with the verdict as a tip.
 */
type State = { phrase: number[]; status: 'listen' | 'play' | 'right' | 'near' | 'miss' | 'show'; at: number; heard?: number; beat: number; retry: boolean; lv: number; full?: boolean; off?: Off };

/** A new phrase on a level, played to the player first. */
const fresh = (at: number, beat: number): State => {
  const lv = (LEVELS[at] ?? LEVELS[0]) as Level;
  return { phrase: makePhrase(lv), status: 'listen', at: firstToPlay(lv), beat, retry: false, lv: at };
};

type PlayBackProps = {
  task: Task;
  coached: boolean;
  standing: Standing;
  /** The level the run leaves, to keep. */
  onStanding: (s: Standing) => void;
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

/** Play it back: Arpely plays a short phrase on the guitar, the player plays it back, in order. */
export function PlayBack({ task, coached, standing: kept, onStanding, nextLabel, session, last, best, onSettle, onNext, onSkipNext, onEnd, note }: PlayBackProps) {
  const desk = useDesktop();
  const short = useMedia('(width < 64rem) and (max-height: 52rem)'); // compact-phone in styles.css
  const total = task.seconds;
  const [held, setPhase] = useState<Phase>('running');
  const [played, reset] = useStopwatch(held === 'running', total);
  const left = Math.max(0, total - played);
  const over = played >= total;
  const running = held === 'running' && !over;
  const [epoch, setEpoch] = useState(0);

  const [standing, setStanding] = useState(kept);
  const misses = useRef(0);
  const [eased, setEased] = useState(false);
  const [state, setState] = useState<State>(() => fresh(kept.at, 0));
  const level = (LEVELS[state.lv] ?? LEVELS[0]) as Level;
  const [clean, setClean] = useState(0);
  const [soundError, setSoundError] = useState<string | null>(null);
  const [sounding, setSounding] = useState(-1);

  const record = useDrillRecord(`${task.id}|playback`, epoch, over);
  useEffect(() => {
    if (!running) return;
    record.start(() => ({ kind: 'playback', targets: [], pool: [], capo: null, settings: { noteGapSec: NOTE_GAP_SEC, listenAfterMs: LISTEN_AFTER_MS, cleanToRaise: CLEAN_TO_RAISE } }), { key: `${task.id}|playback`, epoch });
  }, [running, record, task.id, epoch]);

  useEffect(warmNotes, []);

  // The phrase plays when it's asked, on Replay (a new beat), and again on a resume. Leaving takes its notes with it.
  const { phrase, status, at, heard, beat } = state;
  const up = playedUp(useGuitarPitch());
  const listening = status === 'listen';
  const levelAt = state.lv;
  useEffect(() => {
    if (!running || !listening) return;
    showFixturePhrase(phrase);
    record.log?.mark('phrase', `L${levelAt + 1} ${phrase.map(noteName).join(' ')}`);
    let gone = false;
    let stop: (() => void) | undefined;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const turn = () => setState((s) => (s.beat === beat ? { ...s, status: 'play' } : s));
    playNotes(phrase.map((midi, i) => ({ midi: midi + up, at: i * NOTE_GAP_SEC }))).then(
      (h) => {
        if (gone) return h.stop();
        stop = h.stop;
        setSoundError(null);
        phrase.forEach((_, i) => timers.push(setTimeout(() => setSounding(i), i * NOTE_GAP_SEC * 1000)));
        timers.push(setTimeout(() => setSounding(-1), (phrase.length - 1) * NOTE_GAP_SEC * 1000 + TONE_SEC * 500));
        timers.push(setTimeout(turn, (phrase.length - 1) * NOTE_GAP_SEC * 1000 + LISTEN_AFTER_MS + speakerLagMs()));
      },
      (err: unknown) => {
        if (gone) return;
        setSoundError(soundProblem(err));
        record.log?.mark('sound-error', err instanceof Error ? err.message : undefined);
      },
    );
    return () => {
      gone = true;
      stop?.();
      timers.forEach(clearTimeout);
      setSounding(-1);
    };
  }, [beat, running, listening, phrase, record, levelAt, up]);

  const next = (from: Standing = standing) => setState((s) => fresh(from.at, s.beat + 1));

  // A clean phrase's verdict holds, then the next phrase; a miss waits for Replay, Show me or Next.
  useEffect(() => {
    if (!running || status !== 'right') return;
    const id = setTimeout(() => setState((s) => fresh(standing.at, s.beat + 1)), RIGHT_HOLD_MS);
    return () => clearTimeout(id);
  }, [running, status, beat, standing.at]);

  const settlePhrase = (ok: boolean) => {
    const r = step(standing, misses.current, ok);
    misses.current = r.misses;
    setEased(r.moved === 'down');
    record.log?.mark(ok ? 'clean' : 'missed', r.moved ? `L${r.standing.at + 1}` : undefined);
    setStanding(r.standing);
    if (r.moved) onStanding(r.standing);
    return r.standing;
  };

  const missed = status === 'near' || status === 'miss';
  // One verdict per heard note; a note heard after the phrase ended is dropped.
  // After a miss, playing again is a fresh try at the same phrase from its start: it can still miss, but
  // getting it on a retry moves on without counting as clean, and a phrase's misses count once toward easing off.
  const answer = (midi: number, cents: number) => {
    if (!running) return;
    if (status !== 'play' && !missed) return;
    const from = missed ? firstToPlay(level) : at;
    const retry = state.retry || missed;
    const h = judge(phrase, level, from, midi);
    if (h.kind === 'ignored') return missed ? setState((s) => ({ ...s, status: 'play', at: from, heard: undefined, retry, off: undefined })) : undefined;
    record.log?.mark('heard', `${noteName(midi)} ${h.kind}${retry ? ' retry' : ''}${cents ? ` ${cents}c` : ''}`);
    if (h.kind === 'ok') {
      const off = worseOff(state.off, phrase, h.at - 1, midi, cents);
      if (!h.done) return setState((s) => ({ ...s, status: 'play', at: h.at, heard: undefined, retry, off }));
      if (!retry) {
        setClean((n) => n + 1);
        // The streak shows the phrase's level full while "Got it" holds; the next phrase takes the new one.
        if (settlePhrase(true).at > state.lv) return setState((s) => ({ ...s, at: h.at, status: 'right', heard: undefined, full: true, off }));
      } else {
        // Got on a retry: not clean, but it breaks the run of misses.
        misses.current = 0;
        record.log?.mark('retry-got');
      }
      return setState((s) => ({ ...s, at: h.at, status: 'right', heard: undefined, retry, off }));
    }
    if (!retry) settlePhrase(false);
    setState((s) => ({ ...s, status: h.kind, at: h.at, heard: h.heard, retry: true, off: undefined }));
  };
  const [start, first, due] = level.startGiven ? phrase : [undefined, ...phrase];
  useHeardNotes(running && (status === 'play' || missed), answer, { after: phrase.at(-1), next: first === phrase.at(-1) && due !== start ? due : undefined });

  const result = clean === 0 ? 'zero' : best === undefined ? 'first' : clean > best ? 'best' : 'normal';
  useOnEnd(over, () => {
    onStanding(standing);
    onSettle('done', total, result === 'zero' ? undefined : { value: clean, unit: PLAYBACK_UNIT, best: result === 'best' });
  });

  const [auto, restartAuto] = useAutoNext(coached && over && !note, onNext);

  // A replay of a finished phrase would let it be played back clean twice, so "Got it" has no replay.
  const replay = () => {
    if (!running || status === 'right') return;
    record.log?.mark('replay');
    setState((s) => ({ ...s, status: 'listen', at: firstToPlay(level), heard: undefined, beat: s.beat + 1, off: undefined }));
  };
  const show = () => {
    if (!running || !missed) return;
    record.log?.mark('show');
    setState((s) => ({ ...s, status: 'show' }));
  };
  const skipPhrase = () => {
    if (!running || !(missed || status === 'show')) return;
    record.log?.mark('skip');
    next();
  };
  // The pips earned so far are kept when the minute is left early, not only when it runs out.
  const leave = () => {
    onStanding(standing);
    onEnd();
  };
  const pause = () => setPhase((p) => (p === 'running' ? 'paused' : 'running'));
  const again = () => {
    reset();
    setClean(0);
    misses.current = 0;
    setEased(false);
    setEpoch((e) => e + 1);
    restartAuto();
    setPhase('running');
    next(standing);
  };
  const skip = coached ? { s: onSkipNext } : {};
  useShortcuts(over ? { a: again, Enter: onNext, Escape: session?.exit ?? onEnd, ...skip } : { Space: pause, r: replay, m: show, n: skipPhrase, Escape: leave, ...skip }, { modal: false });

  if (over) {
    const sr = result === 'zero' ? 'No phrases played back.' : `${clean} played back.${result === 'best' ? ' New best.' : ''} Level ${standing.at + 1}.`;
    return (
      <Page>
        {session ? session.top : <ResultTop title={TITLE} onClose={onEnd} />}
        <Result kind={result} value={clean} unit={PLAYBACK_UNIT} last={last} best={best} sr={sr} zeroLine="No phrases played back" extra={result === 'zero' ? undefined : <Streak level={standing.at + 1} n={standing.pips} />} />
        <SaveNote note={note} />
        {coached && nextLabel !== undefined ? <ResultActions coached next={nextLabel ?? 'Finish'} left={auto} of={AUTO_NEXT} onAgain={again} onNext={onNext} onSkip={onSkipNext} /> : <ResultActions onAgain={again} onDone={onNext} />}
      </Page>
    );
  }

  const paused = held === 'paused';
  // Show me's neck already numbers every note, so an upright short phone gives it the slots' and the best bar's height.
  const tight = short && status === 'show';
  const small = tight || phrase.length > 4;
  const given = level.startGiven;
  const heardName = heard !== undefined ? noteName(heard) : undefined;
  const slots: Slot[] = phrase.map((_, i) => {
    if (given && i === 0) return 'given';
    if (status === 'show') return 'idle';
    if (status === 'listen') return i === sounding ? 'sound' : 'idle';
    if (status === 'right' || i < at) return 'ok';
    if (i === at) return status === 'near' ? 'near' : status === 'miss' ? 'miss' : 'wait';
    return 'idle';
  });
  const want = phrase[at];
  const octave = heard !== undefined && want !== undefined ? (heard > want ? 'higher' : 'lower') : '';
  const fx = status === 'right' ? 'heard' : status === 'miss' ? 'wrong' : 'listening';
  // Credited, but a note rang far enough off to name its string: said with the verdict, never instead of it.
  const tip = status === 'right' && state.off ? offBy(phrase, state.off) : undefined;
  const sr = paused
    ? 'Paused.'
    : soundError
      ? soundError
      : status === 'listen'
        ? 'Listen.'
        : status === 'play'
          ? `Your turn. ${at} of ${phrase.length}.`
          : status === 'right'
            ? `All ${phrase.length}. ${tip ? `The ${tip.string} string is ${tip.cents} cents ${tip.way}.` : `${clean} clean.`}`
            : status === 'near'
              ? `Right note, an octave ${octave}.`
              : status === 'miss'
                ? `Heard ${heardName}.`
                : `Level ${standing.at + 1}. ${phrase.map(noteName).join(', ')}.`;
  const line = (
    <div className="flex h-10 items-center">
      {soundError ? (
        <Said kind="miss">{soundError}</Said>
      ) : status === 'listen' ? (
        <span className="text-callout font-semibold text-label2">Listen</span>
      ) : status === 'play' ? (
        <span className="text-callout font-semibold text-label2">Your turn</span>
      ) : status === 'right' ? (
        <Said kind="ok">
          {tip ? (
            <>
              {/* At 320 the longest tip would truncate its way (flat/sharp); the check already says it's got. */}
              <span className="max-narrow:hidden">Got it · </span>
              {`${tip.string} string ${tip.cents}¢ ${tip.way}`}
            </>
          ) : (
            'Got it'
          )}
        </Said>
      ) : status === 'near' ? (
        <Said kind="tip">Right note, an octave {octave}</Said>
      ) : status === 'miss' ? (
        <Said kind="miss">Heard {heardName}</Said>
      ) : null}
    </div>
  );
  const read = (
    <div className="flex flex-col items-end" style={{ width: 120 }}>
      <Count value={clean} />
      <div className={`mt-3 w-full ${tight ? 'hidden sideways:block' : ''}`}>
        <BestTrack value={clean} last={last} best={best} newBest={best !== undefined && clean > best} />
      </div>
    </div>
  );
  const crowded = missed && !desk;
  const streak = state.full ? <Streak level={state.lv + 1} n={CLEAN_TO_RAISE} /> : <Streak level={standing.at + 1} n={standing.pips} eased={eased} />;
  const tools = (
    <div className="flex gap-2.5">
      {/* Three labelled pills don't fit a phone's width with icons, so Replay goes to its icon there. */}
      <Act icon={<SpeakerHigh size={22} weight="fill" aria-hidden />} label={crowded ? '' : 'Replay'} hint={crowded ? 'Replay' : undefined} grow={crowded ? 0.6 : 1} keys="R" onClick={replay} disabled={paused || status === 'right'} />
      {missed && <Act icon={desk ? <Eye size={22} weight="bold" aria-hidden /> : undefined} label="Show me" keys="M" onClick={show} disabled={paused} />}
      {(missed || status === 'show') && <Act icon={desk ? <CaretRight size={22} weight="bold" aria-hidden /> : undefined} label="Next" keys="N" onClick={skipPhrase} disabled={paused} />}
    </div>
  );
  const actions = (
    <DrillActs paused={paused} coached={coached} onPause={pause} onAgain={again} onSkip={onSkipNext} onEnd={leave} />
  );

  return (
    <Page>
      <SrLive>{sr}</SrLive>
      <Top title={TITLE} clock={mmss(left)} clockLabel={`${left} seconds left`} capo end={desk ? undefined : { label: 'End', onClick: leave }} rail={session?.rail(total ? played / total : 0)} />
      <div className="mx-auto flex min-h-0 w-full flex-1 flex-col justify-evenly gap-4 py-2 sideways:grid sideways:grid-cols-2 sideways:content-center sideways:items-center sideways:gap-x-6">
        <div className="flex items-start justify-between gap-3">
          {streak}
          {read}
        </div>
        <div className={`flex-col items-center gap-5 ${tight ? 'hidden sideways:flex' : 'flex'} ${status === 'show' ? 'sideways:gap-2' : 'sideways:col-start-2 sideways:row-span-2 sideways:row-start-1'}`}>
          <PhraseRow slots={slots} phrase={phrase} heard={heardName} small={small} />
          {status !== 'show' && line}
        </div>
        {status === 'show' ? (
          <div className="sideways:col-start-2 sideways:row-span-2 sideways:row-start-1">
            <ShowNeck phrase={phrase} />
          </div>
        ) : (
          <div className="h-6">
            <DrillMeter fx={fx} />
          </div>
        )}
      </div>
      <Foot above={<div className="mt-3 sideways:mt-0">{tools}</div>}>{actions}</Foot>
    </Page>
  );
}
