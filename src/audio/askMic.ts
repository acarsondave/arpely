/* One request for a microphone, and letting go of it. */
import type { AudioEnv } from './inputEnv';

/** Processing meant for voice calls flattens sustained notes and gates quiet ones. */
const CAPTURE = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };

export const stopAll = (stream: MediaStream | null | undefined) => stream?.getTracks().forEach((t) => t.stop());

export const idOf = (track: MediaStreamTrack | undefined) => track?.getSettings?.().deviceId;

/** `exact`, because Chrome lets its own choice beat an `ideal` id. It fails when that mic is gone. */
export const askMic = (env: AudioEnv, deviceId?: string) => env.getUserMedia({ audio: { deviceId: deviceId ? { exact: deviceId } : undefined, ...CAPTURE } });

export const GONE = new Set(['OverconstrainedError', 'NotFoundError']);
export const DENIED = new Set(['NotAllowedError', 'SecurityError']);
