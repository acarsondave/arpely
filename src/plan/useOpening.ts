import { useEffect } from 'react';
import { useAccount } from '../account/session';
import { useSigningIn } from '../account/signingIn';
import { coachVoice } from '../app/coachVoice';
import { useDayKey } from '../app/day';
import { useLibrary } from '../store/library';
import type { Task } from '../store/model';
import { helloLine, prepareOpening } from './coachIntro';
import type { SessionPlan } from './session';

/**
 * On a screen that starts coached or Quick sessions: keeps the opening for `first` loaded, as the days and account
 * settle and a new day starts. None while `first` is undefined, so one of two starts on a screen can stand aside.
 */
export function useOpening(first: Task | undefined, mode: SessionPlan['mode'] = 'coached') {
  const lib = useLibrary();
  const account = useAccount().status;
  const arriving = useSigningIn();
  const today = useDayKey();
  // Read before the first tap, so a coach that is off loads nothing.
  useEffect(() => void coachVoice.ready(), []);
  useEffect(() => prepareOpening(first, mode, lib, account), [first, mode, lib, account, arriving, today]);
}

/** The hello a session of this mode opens with, kept current as the days, account and date settle; none for no mode. */
export function useHello(mode: SessionPlan['mode'] | undefined): string | undefined {
  const lib = useLibrary();
  const account = useAccount().status;
  // Both are read inside helloLine; subscribing re-renders when they change.
  useSigningIn();
  useDayKey();
  return mode && helloLine(mode, lib, account);
}
