import { useEffect, useRef, useState } from 'react';
import { browserName, downloads } from './device';
import { connect, type HelperView } from './helper';

/* The way from a pasted link to a helper that is let in, as the one thing to do now. */

type Stage = 'introduction' | 'get' | 'update' | 'open' | 'allow' | 'stuck' | 'ai';
export type Looking = 'no' | 'downloaded' | 'installed';
type Facts = Pick<HelperView, 'reach' | 'pairing'> & {
  /** Importing can be set up in this browser. */
  here: boolean;
  /** The helper has let this browser in and answers. */
  ready: boolean;
  looking: Looking;
  /** It was downloaded, or said to be there, on an earlier visit. */
  begun: boolean;
  /** This browser was let in once, so its owner knows what the helper is. */
  before: boolean;
};

export function stageOf({ here, ready, reach, pairing, looking, begun, before }: Facts): Stage {
  if (!here) return 'introduction';
  if (ready) return 'ai';
  if (pairing === 'waiting') return 'allow';
  if (reach === 'blocked' || reach === 'ahead' || ['refused', 'expired', 'busy', 'failed'].includes(pairing)) return 'stuck';
  if (looking === 'downloaded') return 'open';
  if (reach === 'old') return 'update';
  if (looking === 'installed') return 'open';
  if (before) return 'get';
  return begun ? 'open' : 'introduction';
}

export type Files = Awaited<ReturnType<typeof downloads>>;
/** The download for this computer, or the two it could be. */
export function useDownloads(): Files {
  const [files, setFiles] = useState<Files>([]);
  useEffect(() => {
    let here = true;
    void downloads().then((f) => here && setFiles(f));
    return () => void (here = false);
  }, []);
  return files;
}

const LOOK_MS = 2000;
/** Looks for the helper until it is found. Never before a press: the browser puts its own question to the person when it is. */
export function useLooking(open: boolean, { reach, pairing }: HelperView): [Looking, (how: Looking) => void] {
  const [looking, setLooking] = useState<Looking>('no');
  if (!open && looking !== 'no') setLooking('no');
  const notYet = looking !== 'no' && pairing === 'no' && ['absent', 'unknown', 'old', 'unpaired'].includes(reach);
  useEffect(() => {
    if (!notYet) return;
    const t = setTimeout(() => void connect(browserName()), LOOK_MS);
    return () => clearTimeout(t);
  }, [notYet]);
  const look = (how: Looking) => {
    setLooking(how);
    void connect(browserName());
  };
  return [looking, look];
}

/** Whether the helper had an AI when it was met here, which ends the way in with `onHad`: one chosen before, in this browser or another, is kept. One whose sign-in was left halfway is still to be chosen. */
export function useHasAi(said: HelperView['said'], onHad: () => void): boolean | null {
  const [had, setHad] = useState<boolean | null>(null);
  if (!said && had !== null) setHad(null);
  if (said && had === null) setHad(!!said.state.ai.choice && said.state.ai.state !== 'signin');
  const has = said && had;
  useEffect(() => {
    if (has) onHad();
  }, [has, onHad]);
  return has;
}

/** What was pressed leaves with its page: the new one starts at its top, and the keyboard goes on from there. */
export function useNewPage(stage: Stage) {
  const page = useRef<HTMLDivElement>(null);
  const last = useRef(stage);
  useEffect(() => {
    if (last.current === stage) return;
    last.current = stage;
    page.current?.scrollIntoView({ block: 'start' });
    if (document.activeElement === document.body) page.current?.closest<HTMLElement>('[role=dialog]')?.focus();
  }, [stage]);
  return page;
}
