import { libraryOwner } from '../account/deviceOwner';
import { rereads } from '../store/db';
import { ask, connected, find, HelperSaid, known, letIn, NoHelper, PATIENT_MS, remember } from './link';
import { round, type Ready, type Round } from './runner';

/* The helper as the screens see it: one connection for the whole app, asked often while someone is watching. */

/** `blocked`: the browser was told not to let Arpely reach it. `unsupported`: Safari never lets a page do that, and doesn't ask. */
type Reach = Round['reach'] | 'unknown' | 'blocked' | 'unsupported';
type HelperView = {
  reach: Reach;
  /** What it said last. Kept while it can't be reached, so the list doesn't empty itself. */
  said: Ready | null;
  /** Waiting for a yes in the helper's own window, or what came of asking. `busy`: that window is already asking about another browser or tab. */
  pairing: 'no' | 'waiting' | 'refused' | 'expired' | 'busy';
};

const WATCHED_MS = 1000;
const IDLE_MS = 10_000;

let view: HelperView = { reach: 'unknown', said: null, pairing: 'no' };
const set = (change: Partial<HelperView>) => {
  view = { ...view, ...change };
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
  if (!connected() && known().pairing) void connect();
  if (running || !connected()) return () => {};
  running = true;
  void askNow().then(next);
  return () => {
    running = false;
    clearTimeout(timer);
  };
}

/** Someone is looking at the list. */
export function watch(): () => void {
  watchers++;
  next();
  return () => void watchers--;
}

const PAIR_MS = 1000;
/** Looks that may go unanswered in a row before the helper counts as closed. */
const MISSES = 5;
type Answer = { state: 'refused' | 'expired' } | { state: 'allowed'; secret: string };
/** What came of the question in the helper's window. A look that goes unanswered says nothing about the question. */
async function answerTo(pairing: string): Promise<Answer> {
  for (let missed = 0; ; ) {
    try {
      const answer = await ask<Answer | { state: 'waiting' }>('GET', `pair/${pairing}`);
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
  if (view.pairing === 'waiting') return;
  if (isSafari()) return set({ reach: 'unsupported' });
  set({ pairing: 'waiting' });
  try {
    const hello = await find(PATIENT_MS);
    if (!hello) return set({ pairing: 'no', reach: await whyAbsent() });
    const open = known().pairing;
    let answer: Answer = open ? await answerTo(open) : { state: 'expired' };
    if (answer.state === 'expired' && browser) {
      const { pairing } = await ask<{ pairing: string }>('POST', 'pair', { browser });
      remember({ pairing });
      answer = await answerTo(pairing);
    }
    remember({ pairing: undefined });
    // Nobody pressed anything on this visit, so a question that ran out before it is not news.
    if (answer.state !== 'allowed') return set({ pairing: answer.state === 'expired' && !browser ? 'no' : answer.state });
    letIn(answer.secret, hello.computer.id);
    set({ pairing: 'no' });
    // A round already under way began without the secret.
    await busy;
    startHelper();
    await askNow();
  } catch (err) {
    if (err instanceof NoHelper) return set({ pairing: 'no', reach: await whyAbsent() });
    if (!(err instanceof HelperSaid)) throw err;
    remember({ pairing: undefined });
    set({ pairing: err.code === 'busy' ? 'busy' : 'no' });
  }
}

export const viewNow = () => view;
