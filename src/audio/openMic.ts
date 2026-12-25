/* Asks the browser for a microphone, and keeps off a wireless headset the player didn't choose (headset.ts says why). */
import { ownMicAhead, ownMicInstead, type Microphone } from './headset';
import type { AudioEnv, Devices } from './inputEnv';

/** Processing meant for voice calls flattens sustained notes and gates quiet ones. */
const CAPTURE = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };

/** `insteadOf`: the wireless headset this mic replaced. `unproven`: Arpely chose it, so whether it hears anything is still to be seen. */
export type OpenedMic = { stream: MediaStream; insteadOf?: string; unproven?: boolean };

export const stopAll = (stream: MediaStream | null | undefined) => stream?.getTracks().forEach((t) => t.stop());

export const idOf = (track: MediaStreamTrack | undefined) => track?.getSettings?.().deviceId;

/** `exact`, because Chrome lets its own choice beat an `ideal` id. It fails when that mic is gone. */
export const askMic = (env: AudioEnv, deviceId?: string) => env.getUserMedia({ audio: { deviceId: deviceId ? { exact: deviceId } : undefined, ...CAPTURE } });

const GONE = new Set(['OverconstrainedError', 'NotFoundError']);
const DENIED = new Set(['NotAllowedError', 'SecurityError']);

/** Without the list the mic that opened simply stays. The `silent` ones are left out, so nothing moves to them. A picked mic that is there is the one to go to, so then the list is whole. */
async function list(devices: Devices, silent: ReadonlySet<string>, picked?: string): Promise<Microphone[]> {
  const all = await devices.list().catch(() => []);
  return picked && all.some((m) => m.deviceId === picked) ? all : all.filter((m) => !silent.has(m.deviceId));
}

/**
 * The picked mic, or else the browser's default unless that is a headset. `known`: a mic was allowed before, so the
 * list has names. Before that they are blank, and the wait would spend the tap Safari wants for its prompt.
 */
export async function openMic(env: AudioEnv, picked: string | undefined, known: boolean, silent: ReadonlySet<string>, current: () => boolean): Promise<OpenedMic> {
  const ahead = !picked && known ? ownMicAhead(await list(env.devices, silent), env.devices.handheld) : undefined;
  if (!current()) throw new DOMException('Stopped before the microphone was asked for', 'AbortError');
  const id = picked || ahead;
  let stream: MediaStream;
  try {
    stream = await askMic(env, id);
  } catch (err) {
    const name = (err as Error)?.name;
    // A picked mic that is gone falls back to the default, and the UI names the device in use. Its other failures are the player's to see.
    if (!id || !current() || (ahead ? DENIED.has(name) : !GONE.has(name))) throw err;
    stream = await askMic(env);
    // The device's own mic has just refused (another app may hold it), so a headset is what there is.
    if (ahead) return { stream };
  }
  const own = await offHeadset(env, stream, picked, silent, current);
  if (own) stopAll(stream);
  return own ?? { stream, unproven: !!ahead };
}

/** The device's own mic opened in place of `stream`, or null when that should stay: it is no headset, the player picked it, or there is no other. `ask` runs just before the request, and false calls it off. */
export async function offHeadset(env: AudioEnv, stream: MediaStream, picked: string | undefined, silent: ReadonlySet<string>, ask: () => boolean): Promise<OpenedMic | null> {
  const track = stream.getAudioTracks()[0];
  const { deviceId, sampleRate } = track?.getSettings?.() ?? {};
  // A picked mic that is gone opened as the default, so what opened is no longer the player's choice.
  if (!track || (picked && (deviceId ?? picked) === picked)) return null;
  const microphones = await list(env.devices, silent, picked);
  const move = ownMicInstead(microphones, { deviceId, label: track.label, sampleRate }, env.devices.handheld);
  if (!move || !ask()) return null;
  // Headphones can take over a running picked mic, which is then still there to go back to.
  const own = picked && microphones.some((m) => m.deviceId === picked) ? picked : move.own;
  try {
    return { stream: await askMic(env, own), insteadOf: move.headset, unproven: own !== picked };
  } catch (err) {
    console.warn('Staying on the headset microphone', err);
    return null;
  }
}
