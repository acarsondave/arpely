/* Asks the browser for a microphone, and moves to the one that suits when the player chose none (headset.ts says which). */
import type { AudioEnv, Devices } from './inputEnv';
import { askMic, DENIED, GONE, stopAll } from './askMic';
import { chosen, micAhead, micInstead, pickHolds } from './micChoice';

/** Requests for a better mic in one session: past this the device keeps handing the sound back, or keeps refusing. */
const MOVES = 4;

/** `insteadOf`: the mic this one replaced. `ours`: Arpely chose it, so when it goes the browser's choice takes over. `unproven`: whether it hears anything is still to be seen. */
export type OpenedMic = { stream: MediaStream; insteadOf?: string; ours: boolean; unproven?: boolean };

/** Without the list the mic that opened simply stays. The `silent` ones are left out, so nothing moves to them. A picked mic that is there is the one to go to, so then the list is whole. */
async function list(devices: Devices, silent: ReadonlySet<string>, picked?: string) {
  const all = await devices.list().catch(() => []);
  return picked && all.some((m) => m.deviceId === picked) ? all : all.filter((m) => !silent.has(m.deviceId));
}

/**
 * The picked mic, or else the browser's default unless another suits better. `known`: a mic was allowed before, so the
 * list has names. Before that they are blank, and the wait would spend the tap Safari wants for its prompt.
 */
export async function openMic(env: AudioEnv, picked: string | undefined, known: boolean, silent: ReadonlySet<string>, current: () => boolean): Promise<OpenedMic> {
  const { handheld } = env.devices;
  const mics = known ? await list(env.devices, silent, picked) : [];
  const held = pickHolds(mics, picked, handheld);
  const ahead = held ? undefined : micAhead(mics, handheld);
  if (!current()) throw new DOMException('Stopped before the microphone was asked for', 'AbortError');
  const id = held || ahead;
  let stream: MediaStream;
  try {
    stream = await askMic(env, id);
  } catch (err) {
    const name = (err as Error)?.name;
    // A picked mic that is gone falls back to the default, and the UI names the device in use. Its other failures are the player's to see.
    if (!id || !current() || (ahead ? DENIED.has(name) : !GONE.has(name))) throw err;
    stream = await askMic(env);
    // The mic Arpely wanted has just refused (another app may hold it), so the default is what there is.
    if (ahead) return { stream, ours: false };
  }
  const other = await betterMic(env, stream, picked, silent, current, { moves: 0 });
  if (other) stopAll(stream);
  return other ?? { stream, ...chosen(!!ahead, handheld) };
}

/** The mic that suits better, opened in place of `stream`, or null when that should stay: it suits, the player picked it, or there is no other. `live` is asked just before the request, and false calls it off. */
export async function betterMic(env: AudioEnv, stream: MediaStream, picked: string | undefined, silent: ReadonlySet<string>, live: () => boolean, tries: { moves: number }): Promise<OpenedMic | null> {
  const track = stream.getAudioTracks()[0];
  const { deviceId, sampleRate } = track?.getSettings?.() ?? {};
  if (!track) return null;
  const { handheld } = env.devices;
  const microphones = await list(env.devices, silent, picked);
  const held = pickHolds(microphones, picked, handheld);
  // A picked mic that is gone opened as the default, so what opened is no longer the player's choice.
  if (held && (deviceId ?? held) === held) return null;
  // Headphones can take over a running picked mic, which is then still there to go back to.
  const back = held && microphones.some((m) => m.deviceId === held) ? held : undefined;
  const move = micInstead(microphones, { deviceId, label: track.label, sampleRate }, handheld) ?? (handheld && back ? { id: back, insteadOf: track.label } : undefined);
  // The headphones went, so the next pair starts a new count.
  if (handheld && microphones.length === 1) tries.moves = 0;
  if (!move || !live() || ++tries.moves > MOVES) return null;
  const id = back ?? move.id;
  try {
    return { stream: await askMic(env, id), insteadOf: move.insteadOf, ...chosen(id !== back, handheld) };
  } catch (err) {
    console.warn('Staying on the microphone that opened', err);
    return null;
  }
}
