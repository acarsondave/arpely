import type { Hello } from './helperTypes';

/* The only place that talks to the helper: a program on this computer that answers on its own address and nowhere else. */

/** The version of the helper's language spoken here, and the oldest one understood. */
const API = 1;
const NEEDS_API = 1;
const PORTS = [47631, 47632, 47633];
/** Long, because a computer busy with a lesson can be slow to answer. Where nothing runs, the browser knows at once. */
const ANSWER_MS = 10_000;
/** Looking up a playlist and trying an AI's key wait for someone else's server. */
const SLOW = /^(playlist|ai)\b/;
const SLOW_MS = 100_000;
/** The browser may first ask the person whether Arpely can reach this computer, and holds the request until they answer. */
export const PATIENT_MS = 120_000;
const KEY = 'arpely.helper';

/** The helper answered, and said no: `unpaired`, `busy`, `key`, `no-room`, `unknown`, the refusals of a link, or `broken` for an answer that makes no sense. */
export class HelperSaid extends Error {
  code: string;
  constructor(code: string) {
    super(`The helper said ${code}`);
    this.code = code;
  }
}
/** Nothing answered. */
export class NoHelper extends Error {}

/**
 * `computer` gave the secret, `before` are the ids it had when the helper was installed earlier, and `pairing` is a question
 * still open in its window. `stranger`: the helper found at `port` is another one, so the secret is not for it.
 */
type Known = { /** What importing takes was read here. */ introduced?: boolean; port?: number; stranger?: boolean; secret?: string; computer?: string; before?: string[]; pairing?: string };
/** Kept here too, so a tab with storage turned off still works until it closes. */
let held: Known = {};
export function known(): Known {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Known;
  } catch {
    return held;
  }
}
export function remember(change: Known) {
  held = { ...known(), ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(held));
  } catch {
    // Storage is off: the next tab asks the helper to connect again.
  }
}
/** Whether this browser was ever let in. Until then nothing is asked of the computer without a press. */
export const connected = () => !!known().secret;
/** Let in by this helper. A browser stays on its computer, so another id than last time is the same computer with the helper installed again. */
export function letIn(secret: string, computer: string) {
  const { computer: last, before = [] } = known();
  remember({ secret, computer, stranger: undefined, pairing: undefined, before: last && last !== computer ? [...before, last] : before });
}

async function send(port: number, method: string, path: string, { body, secret, ms }: { body?: unknown; secret?: string; ms: number }): Promise<unknown> {
  let res: Response;
  let text: string;
  try {
    res = await fetch(`http://127.0.0.1:${port}/v1/${path}`, {
      method,
      headers: { ...(secret ? { Authorization: `Bearer ${secret}` } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(ms),
      // Chrome lets an https page reach a program on the same computer only when it says that is what it means to do.
      targetAddressSpace: 'loopback',
    } as RequestInit);
    text = await res.text();
  } catch (err) {
    throw new NoHelper('No answer', { cause: err });
  }
  let answer: unknown;
  try {
    answer = JSON.parse(text || 'null');
  } catch {
    throw new HelperSaid('broken');
  }
  if (!res.ok) throw new HelperSaid((answer as { error?: string } | null)?.error ?? 'broken');
  return answer;
}

/** One request to the helper that was found last. */
export async function ask<T>(method: string, path: string, body?: unknown): Promise<T> {
  const { port, secret, stranger } = known();
  if (!port) throw new NoHelper('None was ever found');
  return (await send(port, method, path, { body, secret: stranger ? undefined : secret, ms: SLOW.test(path) ? SLOW_MS : ANSWER_MS })) as T;
}

async function greet(port: number, ms: number, secret?: string): Promise<Hello | null> {
  try {
    const hello = (await send(port, 'GET', 'hello', { secret, ms })) as Partial<Hello> | null;
    return hello?.app === 'arpely-helper' && typeof hello.computer?.id === 'string' ? (hello as Hello) : null;
  } catch (err) {
    if (!(err instanceof NoHelper || err instanceof HelperSaid)) throw err;
    return null;
  }
}

/**
 * Finds the helper: where it was last time, then on the other addresses it may have had to take. Someone else using this
 * computer can have one running too, so the one that let this browser in goes first, and only that one is shown the secret.
 */
export async function find(ms = ANSWER_MS): Promise<Hello | null> {
  const { port: last, stranger: was = false, secret, computer } = known();
  const found = (port: number, stranger: boolean) => {
    if (port !== last || stranger !== was) remember({ port, stranger: stranger || undefined });
  };
  let other: { port: number; hello: Hello } | null = null;
  for (const port of new Set([...(last ? [last] : []), ...PORTS])) {
    const stranger = await greet(port, ms);
    // Ours going quiet between the two is no answer, not a no.
    const hello = stranger && secret && stranger.computer.id === computer ? await greet(port, ms, secret) : stranger;
    if (!hello) continue;
    if (hello.paired) {
      found(port, false);
      return hello;
    }
    other ??= { port, hello };
  }
  if (other) found(other.port, !!secret && other.hello.computer.id !== computer);
  return other?.hello ?? null;
}

export type Fit = 'old' | 'ahead' | 'unpaired' | 'ready';
/** Whether the two can work together: the helper needs an update, this page needs a reload, or they aren't connected yet. */
export const fitOf = (h: Hello): Fit => (h.api < NEEDS_API ? 'old' : h.needsApi > API ? 'ahead' : h.paired ? 'ready' : 'unpaired');
