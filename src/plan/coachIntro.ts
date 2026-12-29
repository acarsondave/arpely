import { deviceOwned } from '../account/deviceOwner';
import type { AccountState } from '../account/session';
import { signingIn } from '../account/signingIn';
import { coachVoice } from '../app/coachVoice';
import { has, prepare } from '../audio/coach';
import { EAR_SECONDS, partLine } from '../drills/earPlan';
import { today, type EarLog } from '../ear/path';
import { practisedDays, type LibraryState } from '../store/library';
import { daysMissed, type Task } from '../store/model';
import type { SessionPlan } from './session';

/**
 * The days practised here, or null while some may be missing. Only a device no account has used holds them all. Any
 * other can be missing days: signed in, they can be on their way even when sync says it's in step; signed out (or
 * wrongly shown so), they stay in the account; and a sign-in still on its way brings them soon.
 */
const allDays = (lib: LibraryState, account: AccountState['status']): ReadonlySet<string> | null =>
  lib.status === 'ready' && account === 'signedout' && !signingIn() && !deviceOwned() ? practisedDays(lib) : null;

/**
 * The session's hello: a first-ever session and a return after two or more missed days have their own, claimed only
 * when every day practised is known.
 */
export function helloLine(mode: SessionPlan['mode'], lib: LibraryState, account: AccountState['status']): string {
  const practised = allDays(lib, account);
  if (practised?.size === 0) return 'first_run';
  if (practised && daysMissed(practised, new Date()) >= 2) return 'returning';
  return mode === 'quick' ? 'quick_start' : 'session_start';
}

/** What the coach says to name a task's drill. `log` is the ear training done so far: it decides what that drill opens on. */
export function drillLine(task: Task, log?: EarLog): string {
  // One-minute changes name their pair ("G to C") when the voice has that sentence; it says "one-minute", so 60 s only.
  const pair = task.drill === 'changes' && task.seconds === 60 && task.chords?.length === 2 ? `changes_pair-${task.chords.join('-')}` : '';
  // The chord trainer opens on its first shape, so its intro can name it ("Next up, A minor. Let it ring.").
  const shape = task.drill === 'trainer' && task.chords?.[0] ? `trainer_chord-${task.chords[0]}` : '';
  const part = task.drill === 'ear' && log ? today(log, Date.now(), task.seconds || EAR_SECONDS)[0] : undefined;
  return [pair, shape, part && partLine(part)].find((key) => key && has(key)) ?? `intro_${task.drill === 'none' ? 'timer' : task.drill}`;
}

/** Loads a coached or Quick session's opening lines from the screen before it: Practice opens on its intro, too late to load them. */
export function prepareOpening(first: Task | undefined, mode: SessionPlan['mode'], lib: LibraryState, account: AccountState['status']) {
  if (first) prepare(() => (coachVoice.get() ? [helloLine(mode, lib, account), drillLine(first, lib.status === 'ready' ? lib.earLog : undefined)] : []));
}
