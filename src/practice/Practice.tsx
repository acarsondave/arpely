import { useEffect, useEffectEvent, useState } from 'react';
import { Filming, useRec } from './film';
import { useAccount } from '../account/session';
import { prefetchInstall } from '../app/installEntry';
import { countFinishedSession } from '../app/installState';
import { useKeepAwake } from '../app/keepAwake';
import { navigate, ROUTES } from '../app/router';
import { useInputState, useMicLease } from '../audio/browser';
import { coachLeft, sleepCoach, wakeCoach } from '../audio/coach';
import { advance, clearRun, countsForToday, hasProgress, loadRun, newRun, playedSeconds, restAfter, saveRun, settle, type Outcome, type Run } from '../plan/run';
import { clearSessionPlan, getSessionPlan, type SessionPlan } from '../plan/session';
import { coachVoice } from '../app/coachVoice';
import { storageSentence } from '../store/db';
import { freeMarkId } from '../store/freeDrills';
import { getPref, setPref } from '../store/prefs';
import { knownChordsOf, library, practisedDays, scoreDays, scoreHistory, useLibrary } from '../store/library';
import { dateKey, streak, type DrillKind, type Task } from '../store/model';
import { standingOf } from './standing';
import { ChordDrill, countsByEar, unitOf } from './Chords';
import { TIMING_UNIT } from './drill';
import { StrumTiming } from './Timing';
import { PATTERN_UNIT, StrumPatterns } from './Patterns';
import { CIRCLE_UNIT, NoteCircle } from './Circle';
import { FINDER_UNIT, NoteFinder } from './Finder';
import { asLadder } from '../drills/finderQuiz';
import { PLAYBACK_UNIT, PlayBack } from './PlayBack';
import { asStanding } from '../drills/playbackQuiz';
import { EarQuiz, QUIZ_UNIT } from './EarQuiz';
import { asQuizStanding } from '../drills/chordQuiz';
import { useGuitarPitch } from '../app/guitarPitch';
import { Empty, Intro, Resume, Rest, Summary } from './Coach';
import { CoachBar, type SessionBar, type Voice } from './coachBar';
import { DrillLoading, Rail } from './sessionFrame';
import { MicGate } from './MicGate';
import { useExitResult } from './exitResult';
import { leaveAfterTake, singleClose } from './leaving';
import { useLibraryWait } from './libraryWait';
import { TuneCheck } from './TuneCheck';
import { TUNES } from './tuneCheck';
import { HeadphoneStep } from './HeadphoneStep';
import { isNewPair, pairsRead, useNewPair } from '../audio/headphonePair';
import { Timed } from './Timed';
import { EarPath } from './EarPath';
import { Scales, SCALES_UNIT } from './Scales';
import { asScaleConfig } from '../drills/scales';
import { Spider, SPIDER_UNIT } from './Spider';
import { asSpiderConfig } from '../drills/spider';
import { useScalesPref, useSpiderPref } from '../drills/lastSetup';
import { countStep } from './countTempo';
import { COUNT_STEP_MS, useVoiceSettled } from './intro';
import { useIntroCount } from './introCount';
import { sayIntro, spokenStreak, useCoach } from './coachSpeech';
import { useHello } from '../plan/useOpening';
import { betterTake, gradesOf, type RunGrades } from '../store/reps';
import { playedTime, settleTake } from '../plan/takes';
import { isBestClean } from './coachRest';
import { tick } from './autoNext';

/**
 * Drills that listen: each opens behind the mic gate. A chord drill with the mic on is counted by ear
 * (Chords); every other one, or one run on a timer, goes on the clock and nothing it shows is scored.
 * The note circle is answered by tap, so it never asks for the mic; ear training asks by itself, for the parts
 * that need one.
 */
const LISTENS: ReadonlySet<DrillKind> = new Set(['changes', 'trainer', 'rotation', 'reinforce', 'timing', 'pattern', 'picking', 'finder', 'playback', 'scales', 'spider']);

/** Drills scored against the click: new headphones are measured before the first of them. */
const ON_CLICK: ReadonlySet<DrillKind> = new Set(['timing', 'pattern', 'picking']);

type Stage = 'resume' | 'intro' | 'gate' | 'tune' | 'headphones' | 'task' | 'rest' | 'summary';

/** The practice route: the session Today handed over, task by task. */
export function Practice() {
  const [plan] = useState(getSessionPlan);
  if (!plan) return <NoSession />;
  return (
    <Filming plan={plan}>
      <Session plan={plan} />
    </Filming>
  );
}

/**
 * Practice opened with no session (the desktop sidebar, the address bar, a reload) goes on to the practice room, which
 * plays something outside the routine. Replaced, so Back doesn't land here and bounce forward again.
 */
function NoSession() {
  useEffect(() => navigate(ROUTES.room.path, { replace: true }), []);
  return null;
}

/** A run's kept takes as numbers, by task: the run keeps them as text (it's what the rail shows). */
export function keptScores(run: Run): Map<string, { value: number; unit: string } & RunGrades> {
  const kept = new Map<string, { value: number; unit: string } & RunGrades>();
  for (const [id, r] of Object.entries(run.results)) {
    const s = r?.score;
    const value = Number(s?.value);
    if (s?.unit !== undefined && s.value !== '' && Number.isFinite(value)) kept.set(id, { value, unit: s.unit, ...gradesOf(s) });
  }
  return kept;
}

/**
 * The stage a session opens on. Quick is the coached session on the ticked tasks only,
 * so it resumes and counts in as a full one does; a single task goes straight to its drill.
 */
export function openingStage(plan: SessionPlan, run: Run): Stage {
  if (plan.mode === 'task') return LISTENS.has(plan.tasks[run.at]?.drill ?? 'none') ? 'gate' : 'task';
  return hasProgress(run) && run.at < plan.tasks.length ? 'resume' : 'intro';
}

/**
 * Ending a session before its last task. The task in hand counts for today when its result does, as moving
 * on counts it. A single task closes; a coached one sums up what it did, or just leaves when nothing was
 * played (its place kept).
 */
export function endOf(plan: SessionPlan, run: Run): { mark: string | null; then: 'close' | 'leave' | 'summary' } {
  const task = plan.tasks[run.at];
  const result = task ? run.results[task.id] : undefined;
  const mark = task && result && countsForToday(result.outcome) ? task.id : null;
  if (plan.mode === 'task') return { mark, then: 'close' };
  return { mark, then: Object.keys(run.results).length === 0 ? 'leave' : 'summary' };
}

function Session({ plan }: { plan: SessionPlan }) {
  const coached = plan.mode !== 'task';
  const rec = useRec();
  const [run, setRun] = useState<Run>(() => loadRun(plan) ?? newRun(plan));
  const [stage, setStage] = useState<Stage>(() => openingStage(plan, run));
  const [rest, setRest] = useState({ left: 0, total: 0 });
  // Unknown until read, so the tip never flashes for someone who has already seen it.
  const [tipSeen, setTipSeen] = useState(true);
  const [saveNote, setSaveNote] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  // A routine's Scales task has no setup of its own, so it runs the last one picked.
  // Read again for each task, but never as its drill opens: a setup synced just then would change it as it runs.
  const readAt = `${run.at} ${stage === 'gate' || stage === 'tune' || stage === 'headphones' || stage === 'task' ? 'intro' : stage}`;
  const scalesPref = useScalesPref(readAt);
  const spiderPref = useSpiderPref(readAt);
  const voiceOn = coachVoice.use();
  const voiceSettled = useVoiceSettled();
  useEffect(() => {
    // An unreadable preference leaves the defaults, which is what a fresh install has.
    getPref('micTipSeen').then((v) => setTipSeen(v === true), () => undefined);
  }, []);
  const seeTip = () => {
    setTipSeen(true);
    setPref('micTipSeen', true).catch(() => undefined);
  };
  const voice: Voice = {
    on: voiceOn,
    toggle: () => {
      if (voiceOn) sleepCoach();
      else {
        wakeCoach();
        // On a drill the switch is only there with its result.
        if (stage === 'task') coach.resume();
      }
      coachVoice.set(!voiceOn).catch((err: unknown) => setSaveNote(storageSentence(err)));
    },
  };
  const mic = useInputState();
  // The session's hold on the mic: the gate opens it, the drills after it listen, and leaving turns it off.
  const lease = useMicLease();
  // Whether the gate handed over a live mic: a chord drill is then counted by ear, else it runs on a timer.
  const [byEar, setByEar] = useState(false);
  // The tuning check runs once a session, before its first ear or notes drill heard live.
  const [tuneChecked, setTuneChecked] = useState(false);
  // The coached task whose mic gate and tuning check are behind it, so only its count is left before it.
  const [gated, setGated] = useState<string | null>(null);
  // Counts kept for today's marks, by task, so the mark written on moving on carries the score.
  // A restored run starts from its kept takes, so a weaker retry after a reload can't reach the library.
  const [scores] = useState(() => keptScores(run));
  const [played] = useState(() => playedTime(run));
  const lib = useLibrary();
  const account = useAccount();
  const hello = useHello(stage === 'resume' ? plan.mode : undefined);
  const coach = useCoach(stage === 'headphones' ? 'tune' : stage, plan, run, voiceOn, stage === 'summary' ? spokenStreak(lib, run) : null, byEar, hello, lib.status === 'ready' ? lib.earLog : undefined);
  const pitch = useGuitarPitch();
  // A session reopened straight on Practice (a reload) is the first page to need the library: the
  // summary's streak counts its days. Read once only: a ready library already hears other tabs' writes.
  useEffect(() => {
    if (lib.status === 'loading') void library.load();
  }, [lib.status]);

  const task = plan.tasks[run.at];
  const listens = !!task && LISTENS.has(task.drill);
  // A long task may pass without a touch, so its own length comes on top.
  useKeepAwake(!!task && stage !== 'resume' && stage !== 'summary', `${stage} ${run.at}`, 20 + (task?.seconds ?? 0) / 60);
  const waits = useLibraryWait(lib.status, task?.drill, byEar);

  useEffect(() => {
    if (stage !== 'summary') saveRun(run);
  }, [run, stage]);

  const startTask = (t: Task, gate = LISTENS.has(t.drill)) => {
    if (!tipSeen && LISTENS.has(t.drill)) seeTip();
    setAttempt((n) => n + 1);
    setStage(gate ? 'gate' : 'task');
  };

  // The count runs straight into the drill, so a permission or a tuning check still to come goes before it.
  const micLive = mic.status === 'live';
  const passed = !!task && task.id === gated;
  const newPair = useNewPair();
  const clear = !listens || passed || (micLive && (tuneChecked || !TUNES.has(task.drill)) && !(newPair && ON_CLICK.has(task.drill)));
  // A setup picked for this session is saved as the last one too, and that one hears of a click switched in the drill.
  const scales = plan.scales ? { ...asScaleConfig(plan.scales), ...(scalesPref && { click: scalesPref.click }) } : scalesPref;
  const spider = plan.spider ? { ...asSpiderConfig(plan.spider), ...(spiderPref && { click: spiderPref.click }) } : spiderPref;
  const [count, resetCount] = useIntroCount({
    on: stage === 'intro' && !!task && voiceSettled,
    talk: voiceOn && !passed ? (skipped, late) => sayIntro(plan, run, lib, account.status, skipped, late) : null,
    step: async () => (task ? countStep(task, listens && (passed ? byEar : micLive), { scales, spider }) : COUNT_STEP_MS),
    clear,
    onBlocked: () => task && startTask(task),
    onStart: () => {
      if (!task) return;
      if (listens && !passed) setByEar(micLive);
      startTask(task, !clear);
    },
  });
  const toIntro = () => {
    resetCount();
    setStage('intro');
  };
  /** Past the gate and the tuning check: a coached drill is counted in, one on its own starts. */
  const enter = () => {
    if (!coached || !task) return setStage('task');
    setGated(task.id);
    toIntro();
  };

  // Rest: the clock runs down and the next task's intro follows.
  const restOver = useEffectEvent(toIntro);
  useEffect(() => {
    if (stage !== 'rest') return;
    const id = setTimeout(() => {
      const left = tick(rest.left, coachLeft());
      if (left > 0) setRest({ ...rest, left });
      else restOver();
    }, 1000);
    return () => clearTimeout(id);
  }, [stage, rest]);

  // A Close still saving when the user leaves another way (Back, the sidebar) keeps its mark but stays where they went.
  // A closure rather than a ref: the lint rejects passing a ref into the useState initializer that builds `close`.
  const [mounted] = useState(() => {
    let on = true;
    return { set: (v: boolean) => void (on = v), get: () => on };
  });
  useEffect(() => {
    mounted.set(true);
    return () => mounted.set(false);
  }, [mounted]);
  const exit = () => mounted.get() && navigate(ROUTES.today.path);
  // Leaving waits for the take: a clip that can't be kept holds the drill with Recording stopped, and the next
  // Close leaves. A running clock has no result screen to hold a failed save on, so that one always leaves.
  const [afterTake] = useState(leaveAfterTake);
  const leave = (go: () => void, lost = () => {}) => (rec ? afterTake(rec.stop, go, () => !mounted.get(), lost) : go());

  const finish = (final: Run) => {
    clearRun();
    // Stop filming here, not on unmount, so a clip that can't be kept is said on the summary.
    void rec?.stop();
    // The install reminder waits for a second finished session in a tab; its chunk comes now, before Today.
    countFinishedSession();
    prefetchInstall();
    setRun(final);
    setStage('summary');
  };

  const record = (t: Task, outcome: Outcome, seconds: number, score?: { value: number; unit: string; best: boolean } & RunGrades) => {
    // Again keeps the better take: a weaker or uncounted retry never replaces a counted one.
    if (score) scores.set(t.id, betterTake(scores.get(t.id), { value: score.value, unit: score.unit, ...gradesOf(score) }));
    // The rail and summary follow the same rule (takes.ts).
    played.add(t.id, outcome, seconds);
    const take = (r: Run) => ({ outcome, seconds, ...(score && { score: { value: String(score.value), unit: score.unit, best: score.best, before: scoreHistory(lib, t.id, score.unit).best, bestClean: isBestClean(lib.days, t.id, score.unit, score.reps, r.results[t.id]?.score), ...gradesOf(score) } }) });
    coach.result(t, take(run));
    setRun((r) => settleTake(r, t, take(r)));
  };

  // Once the session has gone (Close, then Back during a take's save) nothing can show the note, so the console says it.
  const noteSave = (err: unknown) => (mounted.get() ? setSaveNote(storageSentence(err, 'Today’s practice')) : console.error('Today’s practice couldn’t be saved.', err));
  const [close] = useState(() =>
    singleClose(
      // Any drill's task isn't in the routine: it keeps the day and the time played, and ticks nothing.
      (id) => (plan.free ? library.markDone([freeMarkId(plan.tasks[0]?.drill ?? 'none', plan.createdAt)], { seconds: played.of(id) }) : library.markDone([id], { score: scores.get(id) })),
      () => {
        // After unmount a newer session may own storage by now; only this session's own plan is cleared.
        if (getSessionPlan()?.createdAt === plan.createdAt) {
          clearRun();
          clearSessionPlan();
        }
        exit();
      },
      noteSave,
    ),
  );

  const moveOn = (skipped: boolean) => {
    if (!task) return;
    let next = run;
    if (skipped) next = settle(next, task, { outcome: 'skipped', seconds: next.results[task.id]?.seconds ?? 0 });
    const result = next.results[task.id];
    const counts = !!result && countsForToday(result.outcome);
    if (plan.mode === 'task') {
      leave(() => void close(counts ? task.id : null));
      return;
    }
    if (counts) library.markDone([task.id], { score: scores.get(task.id) }).catch(noteSave);
    next = advance(next);
    if (next.at >= plan.tasks.length) {
      finish(next);
      return;
    }
    setRun(next);
    if (coached) {
      const total = restAfter(task);
      setRest({ left: total, total });
      setStage('rest');
    } else {
      startTask(plan.tasks[next.at] as Task);
    }
  };

  const end = () => {
    const { mark, then } = endOf(plan, run);
    if (then === 'close') {
      leave(() => void close(mark, true));
      return;
    }
    if (mark) library.markDone([mark], { score: scores.get(mark) }).catch(noteSave);
    if (then === 'leave') {
      leave(exit);
      return;
    }
    finish(run);
  };

  const exitResult = useExitResult({
    run,
    last: run.at + 1 >= plan.tasks.length,
    mark: endOf(plan, run).mark,
    save: (id) => library.markDone([id], { score: scores.get(id) }),
    note: noteSave,
    leave,
    mounted: mounted.get,
    exit,
    finish: () => moveOn(false),
  });

  const done = () => {
    clearSessionPlan();
    clearRun();
    exit();
  };

  if (stage === 'summary') {
    const seconds = playedSeconds(run);
    // No streak until the days are read; a library that can't be read says so rather than showing 0.
    const days = lib.status === 'ready' ? streak(practisedDays(lib), new Date()) : null;
    const note = saveNote ?? (lib.status === 'failed' ? storageSentence(lib.error, 'Today’s practice') : null);
    return <Summary plan={plan} run={run} streak={days} seconds={seconds} note={note} onDone={done} />;
  }
  // A plan with nothing left in it (a routine emptied since the session started) is the empty routine.
  if (!task) return <Empty routine={plan.routineName} onDone={done} onEdit={done} />;
  if (stage === 'resume') {
    return (
      <Resume
        plan={plan}
        run={run}
        onExit={exit}
        onResume={toIntro}
        onRestart={() => {
          clearRun();
          setRun(newRun(plan));
          toIntro();
        }}
      />
    );
  }
  if (stage === 'intro') {
    return <Intro plan={plan} run={run} count={count} hint={listens && !tipSeen && mic.status === 'prompt'} voice={voice} onDismissHint={seeTip} onExit={exit} />;
  }
  if (stage === 'rest') {
    return <Rest plan={plan} run={run} left={rest.left} total={rest.total} voice={voice} onSkip={toIntro} onExit={exit} />;
  }
  if (stage === 'gate') {
    return (
      <MicGate
        key={task.id}
        task={task}
        lease={lease}
        onContinue={() => {
          setByEar(micLive);
          if (micLive && !tuneChecked && TUNES.has(task.drill)) setStage('tune');
          else if (micLive && ON_CLICK.has(task.drill)) void pairsRead().then(() => mounted.get() && (isNewPair() ? setStage('headphones') : enter()));
          else enter();
        }}
        onClose={exit}
      />
    );
  }
  // Tune now keeps a filmed take, then opens the tuner; its Back to drill returns here and the check runs again.
  if (stage === 'tune') return <TuneCheck key={task.id} onStart={() => (setTuneChecked(true), enter())} onTune={() => leave(() => navigate(ROUTES.tuner.path, { state: { practice: true } }))} onClose={exit} />;
  if (stage === 'headphones') return <HeadphoneStep key={task.id} onDone={enter} onClose={exit} />;
  if (waits) return <DrillLoading title={task.title} onClose={end} />;
  const session: SessionBar | undefined = coached
    ? {
        rail: (live) => <Rail plan={plan} run={run} live={live} />,
        top: <CoachBar plan={plan} run={run} voice={voice} result={task.title} onExit={exitResult.press} />,
        exit: exitResult.press,
      }
    : undefined;
  const onward = (skipped: boolean) => {
    // Exit is still saving: it already counts this task, so nothing else may move the session on.
    if (exitResult.waiting) return;
    // Next writes the tick Exit couldn't, and says so again if it fails again.
    if (exitResult.failed) setSaveNote(null);
    moveOn(skipped);
  };
  // What every drill takes from the session. A coached task always hands over to a rest, which is what the
  // next action names; its failed save is said on the summary, or here when Exit is what failed.
  const frame = {
    coached,
    nextLabel: coached ? (plan.tasks[run.at + 1] ? 'Rest' : null) : undefined,
    session,
    onNext: () => onward(false),
    onSkipNext: () => onward(true),
    onEnd: end,
    note: coached && !exitResult.failed ? null : saveNote,
  };
  if (byEar && countsByEar(task)) {
    const kept = scoreHistory(lib, task.id, unitOf(task));
    return (
      <ChordDrill
        key={`${task.id}:${attempt}`}
        task={task}
        {...frame}
        last={kept.last}
        best={kept.best}
        onSettle={(outcome, seconds, score) => record(task, outcome, seconds, score)}
      />
    );
  }
  if (byEar && (task.drill === 'timing' || task.drill === 'picking')) {
    const kept = scoreHistory(lib, task.id, TIMING_UNIT);
    return (
      <StrumTiming
        key={`${task.id}:${attempt}`}
        task={task}
        {...frame}
        last={kept.last}
        best={kept.best}
        onSettle={(outcome, seconds, score) => record(task, outcome, seconds, score)}
      />
    );
  }
  if (byEar && task.drill === 'pattern') {
    // One pass over the task's days gives last and best, and the standing: the days before today, plus
    // today's best counted take so far (stored, or kept in this session but not yet saved).
    const days = scoreDays(lib, task.id, PATTERN_UNIT);
    const values = days.map((d) => d.value);
    const today = dateKey(new Date());
    const held = scores.get(task.id);
    const todays = [...days.flatMap((d) => (d.date === today ? [d.value] : [])), ...(held?.unit === PATTERN_UNIT ? [held.value] : [])];
    // Any drill keeps no score, so it shows no standing either.
    const standing = plan.free ? undefined : { before: standingOf(days.flatMap((d) => (d.date < today ? [d.value] : []))), ...(todays.length > 0 && { todayBest: Math.max(...todays) }) };
    return (
      <StrumPatterns
        key={`${task.id}:${attempt}`}
        task={task}
        {...frame}
        last={values.at(-1)}
        best={values.length > 0 ? Math.max(...values) : undefined}
        standing={standing}
        onSettle={(outcome, seconds, score) => record(task, outcome, seconds, score)}
      />
    );
  }
  if (task.drill === 'circle') {
    const kept = scoreHistory(lib, task.id, CIRCLE_UNIT);
    return (
      <NoteCircle
        key={`${task.id}:${attempt}`}
        task={task}
        {...frame}
        last={kept.last}
        best={kept.best}
        onSettle={(outcome, seconds, score) => record(task, outcome, seconds, score)}
      />
    );
  }
  if (task.drill === 'chordtype' || task.drill === 'nextchord') {
    const kind = task.drill;
    const kept = scoreHistory(lib, task.id, QUIZ_UNIT);
    return (
      <EarQuiz
        key={`${task.id}:${attempt}`}
        task={task}
        kind={kind}
        standing={asQuizStanding(lib.quiz, kind)}
        onStanding={(s) => void library.setQuiz(kind, s).catch(noteSave)}
        known={knownChordsOf(lib)}
        byEar={byEar}
        pitch={pitch}
        {...frame}
        last={kept.last}
        best={kept.best}
        onSettle={(outcome, seconds, score) => record(task, outcome, seconds, score)}
      />
    );
  }
  if (task.drill === 'ear') {
    return (
      <EarPath
        key={`${task.id}:${attempt}`}
        task={task}
        log={lib.earLog}
        onKeep={(r) => void library.addEarRuns([r]).catch(noteSave)}
        lease={lease}
        bestOf={(unit) => scoreHistory(lib, task.id, unit).best}
        {...frame}
        onSettle={(outcome, seconds, score) => record(task, outcome, seconds, score)}
      />
    );
  }
  if (task.drill === 'finder') {
    const kept = scoreHistory(lib, task.id, FINDER_UNIT);
    return (
      <NoteFinder
        key={`${task.id}:${attempt}`}
        task={task}
        byEar={byEar}
        ladder={asLadder(lib.finder)}
        onClimb={(l) => void library.setFinder(l).catch(noteSave)}
        {...frame}
        last={kept.last}
        best={kept.best}
        onSettle={(outcome, seconds, score) => record(task, outcome, seconds, score)}
      />
    );
  }
  // A scale is graded by ear (no mic: the timer below, uncounted).
  if (byEar && task.drill === 'scales') {
    if (!scales) return null;
    const kept = scoreHistory(lib, task.id, SCALES_UNIT);
    return (
      <Scales
        key={`${task.id}:${attempt}`}
        task={task}
        cfg={scales}
        {...frame}
        last={kept.last}
        best={kept.best}
        onSettle={(outcome, seconds, score) => record(task, outcome, seconds, score)}
      />
    );
  }
  // The spider follows by ear too; without a mic it's a plain timer below.
  if (byEar && task.drill === 'spider') {
    if (!spider) return null;
    return (
      <Spider
        key={`${task.id}:${attempt}`}
        task={task}
        cfg={spider}
        {...frame}
        best={scoreHistory(lib, task.id, SPIDER_UNIT).best}
        onSettle={(outcome, seconds, score) => record(task, outcome, seconds, score)}
      />
    );
  }
  // Playing a phrase back needs the mic; without one it falls to the timer below, uncounted.
  if (byEar && task.drill === 'playback') {
    const kept = scoreHistory(lib, task.id, PLAYBACK_UNIT);
    return (
      <PlayBack
        key={`${task.id}:${attempt}`}
        task={task}
        standing={asStanding(lib.playback)}
        onStanding={(s) => void library.setPlayback(s).catch(noteSave)}
        {...frame}
        last={kept.last}
        best={kept.best}
        onSettle={(outcome, seconds, score) => record(task, outcome, seconds, score)}
      />
    );
  }
  return (
    <Timed
      key={`${task.id}:${attempt}`}
      task={task}
      uncounted={listens}
      kept={countsForToday(run.results[task.id]?.outcome ?? 'skipped')}
      {...frame}
      onSettle={(outcome, seconds) => record(task, outcome, seconds)}
    />
  );
}
