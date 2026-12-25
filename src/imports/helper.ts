import { useSyncExternalStore } from 'react';
import { libraryOwner } from '../account/deviceOwner';
import { rereads } from '../store/db';
import { ask, connected, find, fitOf, HelperSaid, known, letIn, NoHelper, PATIENT_MS, remember } from './link';
import { round, type Ready, type Round } from './runner';

/* The helper as the screens see it: one connection for the whole app, asked often while someone is watching. */

/** `blocked`: the browser was told not to let Arpely reach it. `unsupported`: Safari never lets a page do that, and doesn't ask. */
type Reach = Round['reach'] | 'unknown' | 'blocked' | 'unsupported';
export type HelperView = {
  reach: Reach;
  /** What it said last. Kept while it can't be reached, so the list doesn't empty itself. */
  said: Ready | null;
  /** `finding` it, `waiting` for a yes in the helper's own window, or what came of asking. `busy`: that window is already asking about another browser or tab. `failed`: its answer made no sense. */
  pairing: 'no' | 'finding' | 'waiting' | 'refused' | 'expired' | 'busy' | 'failed';
};

const WATCHED_MS = 1000;
const IDLE_MS = 10_000;

let view: HelperView = { reach: 'unknown', said: null, pairing: 'no' };
const listeners = new Set<() => void>();
const set = (change: Partial<HelperView>) => {
  view = { ...view, ...change };
  listeners.forEach((l) => l());
};
/** Someone else's lessons are not shown to whoever signed in after them. */
function forgetOthers() {
  if (view.said && view.said.me !== libraryOwner().me) set({ said: null });
}
rereads.add(forgetOthers);

/** By name: Safari answers the permission question as if it might still say yes. Every browser on an iPhone or iPad is Safari inside. */
const isSafari = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || /^((?!chrome|chromium|android).)*safari/i.test(navigator.userAgent);

/** What the browser would say to reaching this computer. `unknown` in one that doesn't know the question. */
async function permission(): Promise<PermissionState | 'unknown'> {
  try {
    return (await navigator.permissions.query({ name: 'loopback-network' as PermissionName })).state;
  } catch {
    return 'unknown';
  }
}
/** A refused permission looks the same as nothing there, so the browser is asked which it was. */
const whyAbsent = async (): Promise<Reach> => ((await permission()) === 'denied' ? 'blocked' : 'absent');

let busy: Promise<void> | null = null;
/** Asks now. Rounds never overlap: two at once could hand over or collect the same lesson twice. */
export const askNow = (): Promise<void> => (busy ??= once().finally(() => (busy = null)));

async function once() {
  if (isSafari()) return set({ reach: 'unsupported' });
  try {
    // A browser that forgot its yes asks again: wait for the person before calling the helper gone.
    const r = await round((await permission()) === 'prompt' ? PATIENT_MS : undefined);
    forgetOthers();
    if (!r) return;
    if (r.reach === 'ready') return set({ reach: 'ready', said: r, pairing: 'no' });
    set({ reach: r.reach === 'absent' ? await whyAbsent() : r.reach });
  } catch (err) {
    // One thing it couldn't do must not hide what it said before; the next round tries again.
    console.error('Imports: a round with the helper failed', err);
  }
}

let watchers = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let running = false;
function next() {
  clearTimeout(timer);
  if (running) timer = setTimeout(() => void askNow().then(next), watchers ? WATCHED_MS : IDLE_MS);
}

/**
 * Keeps asking for as long as the app is open. Does nothing in a browser that was never connected: the first question the
 * browser asks must follow a press. One that was reloaded while the helper's window was asking goes on waiting for that.
 */
export function startHelper(): () => void {
  // Also with a secret: a helper that was installed again doesn't know the old one, and asks once more.
  if (known().pairing) void connect();
  if (running || !connected()) return () => {};
  running = true;
  void askNow().then(next);
  return () => {
    running = false;
    clearTimeout(timer);
  };
}

/** Another tab of this browser may have been let in: then this one is too, without a press or a reload. */
export const joinOtherTab = () => void (connected() && startHelper());

/** Whether this computer can import: let in, and an AI chosen. Taken for true until the helper has answered on this visit. */
export const isSetUp = ({ said }: HelperView) => connected() && (!said || !!said.state.ai.choice);

/** Someone is looking at the list. */
export function watch(): () => void {
  watchers++;
  next();
  return () => void watchers--;
}

async function letInNow() {
  set({ pairing: 'no' });
  // A round already under way began without the secret.
  await busy;
  startHelper();
  await askNow();
}

const PAIR_MS = 1000;
/** Looks that may go unanswered in a row before the helper counts as closed. */
const MISSES = 5;
type Answer = { state: 'refused' | 'expired' } | { state: 'allowed'; secret: string };
/** What came of the question in the helper's window. A look that goes unanswered says nothing about the question. */
async function answerTo(pairing: string): Promise<Answer> {
  for (let missed = 0; ; ) {
    try {
      const answer = await ask<Answer | { state: 'waiting' } | null>('GET', `pair/${pairing}`);
      if (!answer || !['waiting', 'refused', 'expired', 'allowed'].includes(answer.state) || (answer.state === 'allowed' && !answer.secret)) throw new HelperSaid('broken');
      if (answer.state !== 'waiting') return answer;
      missed = 0;
    } catch (err) {
      if (!(err instanceof NoHelper) || ++missed >= MISSES) throw err;
    }
    await new Promise((r) => setTimeout(r, PAIR_MS));
  }
}

/**
 * Asks the helper to let this browser in, under this name. It asks the person, in its own window. A question still open
 * there is picked up again; without a name, that is all this does.
 */
export async function connect(browser?: string): Promise<void> {
  if (view.pairing === 'finding' || view.pairing === 'waiting') return;
  if (isSafari()) return set({ reach: 'unsupported' });
  set({ pairing: 'finding' });
  try {
    const hello = await find(PATIENT_MS);
    if (!hello) return set({ pairing: 'no', reach: await whyAbsent() });
    const fit = fitOf(hello);
    if (fit === 'old' || fit === 'ahead') return set({ pairing: 'no', reach: fit });
    // It was only closed: it knows this browser, so there is nothing to ask the person.
    if (fit === 'ready') {
      remember({ pairing: undefined });
      return await letInNow();
    }
    const open = known().pairing;
    if (open) set({ pairing: 'waiting' });
    let answer: Answer = open ? await answerTo(open) : { state: 'expired' };
    if (answer.state === 'expired' && browser) {
      const pairing = (await ask<{ pairing?: string } | null>('POST', 'pair', { browser }))?.pairing;
      if (!pairing) throw new HelperSaid('broken');
      remember({ pairing });
      set({ pairing: 'waiting' });
      answer = await answerTo(pairing);
    }
    remember({ pairing: undefined });
    // Nobody pressed anything on this visit, so a question that ran out before it is not news.
    if (answer.state !== 'allowed') return set({ pairing: answer.state === 'expired' && !browser ? 'no' : answer.state });
    letIn(answer.secret, hello.computer.id);
    await letInNow();
  } catch (err) {
    if (err instanceof NoHelper) return set({ pairing: 'no', reach: await whyAbsent() });
    if (!(err instanceof HelperSaid)) throw err;
    remember({ pairing: undefined });
    set({ pairing: err.code === 'busy' ? 'busy' : err.code === 'broken' ? 'failed' : 'no' });
  }
}

export const viewNow = () => view;
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useHelper = () => useSyncExternalStore(subscribe, viewNow);
