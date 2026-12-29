import { useEffect, useRef } from 'react';
import { coachLeft, dropUnsaid, has, prepare, say, sleepCoach, stopCoach } from '../audio/coach';
import type { AccountState } from '../account/session';
import { countsForToday, newRun, restAfter, type Run } from '../plan/run';
import { drillLine, helloLine } from '../plan/coachIntro';
import type { SessionPlan } from '../plan/session';
import { practisedDays, type LibraryState } from '../store/library';
import { dateKey, streak, type Task } from '../store/model';
import { restLines, resultLines, type Take } from './coachRest';
import { readTempoAhead, tempoAhead } from './coachTempo';
import { AUTO_NEXT } from './autoNext';
import type { EarLog } from '../ear/path';

type Stage = 'resume' | 'intro' | 'gate' | 'tune' | 'task' | 'rest' | 'summary';

/** What the coach says before a task: a hello on the session's first, a heads-up on its last, then the drill. */
function introLines(plan: SessionPlan, run: Run, log?: EarLog, hello = plan.mode === 'quick' ? 'quick_start' : 'session_start', take = false): string[] {
  const task = plan.tasks[run.at];
  if (!task) return [];
  const opening = run.at === 0 && Object.keys(run.results).length === 0 ? [hello] : [];
  const last = plan.tasks.length > 1 && run.at === plan.tasks.length - 1 ? ['last_task'] : [];
  return [...opening, ...last, drillLine(task, log), ...tempoAhead(task, take)];
}

/**
 * Says the task's intro lines and returns how long they take in ms; 0 when the coach can't speak yet. `skipped`
 * is called if they don't play after all (not loaded in time), so the intro needn't wait out their silence; `late` if
 * they start late, so the count waits for them.
 */
export const sayIntro = (plan: SessionPlan, run: Run, lib: LibraryState, account: AccountState['status'], skipped?: () => void, late?: (ms: number) => void): number =>
  // Until the library is read its log is empty, which would name the first step to everyone.
  say(introLines(plan, run, lib.status === 'ready' ? lib.earLog : undefined, helloLine(plan.mode, lib, account), true), { skipped, late });

/**
 * The streak to say at the end, or null when this session added nothing to it. Today counts already: the last
 * task's mark can still be saving when the summary opens.
 */
export function spokenStreak(lib: LibraryState, run: Run): number | null {
  if (lib.status !== 'ready' || !Object.values(run.results).some((r) => countsForToday(r.outcome))) return null;
  const now = new Date();
  return streak(new Set([...practisedDays(lib), dateKey(now)]), now);
}

/**
 * The coach's lines outside the intro (which times its count by them, so Practice says those itself): how a drill
 * went as its result comes up, a word at a long rest (both coachRest.ts), and the end (with the streak once the days
 * are read). A result still being said when the rest or the summary opens is left to finish, and theirs follows it.
 * Quiet the moment a drill, the mic gate or the tuning check starts, or the voice is turned off, so it never
 * talks over the metronome or what the mic hears. Value lines are whole recorded sentences, said only where
 * the voice has one for that value (scripts/coach/values.mjs). `hello` is the session's, for the resume card's Start over.
 */
export function useCoach(stage: Stage, plan: SessionPlan, run: Run, voiceOn: boolean, days: number | null = null, byEar = false, hello?: string, log?: EarLog) {
  // Read when the stage changes, not as dependencies: a streak read late mustn't restart the summary's line.
  const now = useRef({ plan, run, days });
  useEffect(() => {
    now.current = { plan, run, days };
  });
  // Leaving the session ends the line and rests the audio until the next tap. Deferred a tick: StrictMode's
  // rehearsal unmount remounts at once, and stopping then would cut the intro it has just started.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      setTimeout(() => mounted.current || sleepCoach(), 0);
    };
  }, []);
  /** The take whose result was last on the screen, and whether a run short of the best has been reassured this session. */
  const shown = useRef<{ task: Task; take: Take } | null>(null);
  const reassured = useRef(false);
  // A drill opened on its own ends with its result, and the coach has no part in it.
  const sayResult = () => {
    if (!shown.current || plan.mode === 'task') return;
    const { task, take } = shown.current;
    const lines = resultLines(task.drill, take, { last: plan.tasks.at(-1)?.id === task.id, reassured: reassured.current });
    if (lines.includes('below_best')) reassured.current = true;
    if (lines.length > 0) say(lines, { room: AUTO_NEXT * 1000 });
  };
  const was = useRef<Stage | null>(null);
  const stageFrom = useRef(0);
  useEffect(() => {
    const moved = was.current !== stage;
    was.current = stage;
    if (moved) stageFrom.current = performance.now();
    if (!voiceOn || plan.mode === 'task') return void stopCoach();
    if (stage !== 'rest' && stage !== 'summary') {
      // The drill opens on the count's last word, which ends by itself. The voice coming on at a result is answered there.
      if (moved && stage !== 'intro') stopCoach(stage === 'task');
      return;
    }
    dropUnsaid();
    let id: ReturnType<typeof setTimeout> | undefined;
    const speak = () => {
      const left = coachLeft();
      if (left > 0) return void (id = setTimeout(speak, left));
      const at = now.current;
      if (stage === 'rest') {
        const rested = at.plan.tasks[at.run.at - 1];
        const answered = shown.current?.take.outcome === 'skipped' && shown.current.task.id === rested?.id;
        const lines = restLines(at.plan, at.run, answered);
        // A line slow to load has what's left of the rest: the voice can come on part way.
        if (lines.length > 0) say(lines, { room: rested ? restAfter(rested) * 1000 - (performance.now() - stageFrom.current) : 0 });
        return;
      }
      const count = `streak_days-${at.days}`;
      const streakLine = at.days !== null && at.days > 1 ? [has(count) ? count : 'streak_continue'] : [];
      say([at.plan.mode === 'quick' ? 'quick_end' : 'session_end', ...streakLine], { room: Infinity });
    };
    speak();
    return () => clearTimeout(id);
  }, [stage, voiceOn, plan.mode]);
  // Load the next intro's lines while there's time before it: a rest or the resume card (both its ways on). At a rest
  // with the mic live, read ahead its tempo move too; off the mic, a timing task runs on the clock, which never moves.
  useEffect(() => {
    if (!voiceOn || plan.mode === 'task' || (stage !== 'rest' && stage !== 'resume')) return;
    const load = () => prepare(() => [...introLines(plan, run, log, hello), ...(stage === 'resume' ? introLines(plan, newRun(plan), log, hello) : [])]);
    load();
    return stage === 'rest' && byEar ? readTempoAhead(plan, run, load) : undefined;
  }, [stage, voiceOn, byEar, plan, run, hello, log]);
  return {
    /** A drill has ended and its result is on the screen. */
    result: (task: Task, take: Take) => {
      shown.current = { task, take };
      if (voiceOn) sayResult();
    },
    /** The voice was turned on at a result. */
    resume: sayResult,
  };
}
