import type { AudioEnv, AudioGraph } from './inputEnv';
import { messageOf } from './inputState';

/**
 * How long a refused resume waits before failing the session. iOS can stop the context (a call, Siri, the
 * lock button) a moment before the page reports itself hidden; if the page goes in that window, its return
 * resumes the mic instead.
 */
const RESUME_GRACE_MS = 1000;

/**
 * Browsers suspend audio in background tabs, and the OS can take it while the page is in front: pick up again
 * on return, or at once. Resolves with the error's message if the context won't resume, and with nothing if it did, if
 * the page went to the background meanwhile, or if the OS still holds the audio (Siri, a call): then the return
 * to the page, or the context leaving 'interrupted', tries again.
 */
export async function wake(env: AudioEnv, graph: AudioGraph, current: () => boolean): Promise<string | undefined> {
  try {
    await graph.resume();
    return undefined;
  } catch {
    await env.wait(RESUME_GRACE_MS);
  }
  if (!current() || graph.running || !env.visible() || graph.held) return undefined;
  try {
    await graph.resume();
  } catch (err) {
    if (current() && env.visible() && !graph.held) return messageOf(err);
  }
  return undefined;
}
