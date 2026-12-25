/**
 * Every state the microphone can be in. A denied, quiet or unplugged mic is a normal state the UI
 * shows plainly, never an exception it hides.
 */
export type InputState =
  /** Not started; the browser will ask for permission on start. */
  | { status: 'prompt' }
  /** Not started; permission already granted. */
  | { status: 'off' }
  /** `allowed`: it was already allowed (off or live) when this start began, so no prompt is coming. */
  | { status: 'starting'; allowed: boolean }
  | { status: 'live'; device: string }
  /** The user or a browser policy blocked the microphone. */
  | { status: 'denied' }
  /** This browser or context can't record (no Web Audio or getUserMedia, or not served over https). */
  | { status: 'unavailable' }
  | { status: 'no-device' }
  /** Another app holds the device. */
  | { status: 'busy' }
  /** It was live, then the device was unplugged or the permission revoked. */
  | { status: 'device-lost' }
  | { status: 'failed'; message: string };

export type Permission = 'granted' | 'denied' | 'prompt';

/** A mic not running, as the browser's permission leaves it. */
export const idle = (p: Permission): InputState => (p === 'granted' ? { status: 'off' } : p === 'denied' ? { status: 'denied' } : { status: 'prompt' });

const DENIED = new Set(['NotAllowedError', 'SecurityError']);
const NO_DEVICE = new Set(['NotFoundError', 'OverconstrainedError']);
// Firefox reports a device held by another app as AbortError, Chrome and Safari as NotReadableError.
const BUSY = new Set(['NotReadableError', 'AbortError']);

export const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** Maps a getUserMedia rejection to the state the user sees. */
export function stateForMediaError(err: unknown): InputState {
  const name = err instanceof Error ? err.name : '';
  if (DENIED.has(name)) return { status: 'denied' };
  if (NO_DEVICE.has(name)) return { status: 'no-device' };
  if (BUSY.has(name)) return { status: 'busy' };
  // getUserMedia throws TypeError when the page isn't a secure context.
  if (name === 'TypeError') return { status: 'unavailable' };
  return { status: 'failed', message: messageOf(err) };
}
