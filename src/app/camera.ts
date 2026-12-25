/**
 * The camera: the end-of-day film offer opens it, the technique check and filmed sessions film with it.
 * The microphone stays in src/audio/; this file is the one other place allowed to call getUserMedia.
 */

import type { VideoQuality } from '../store/db';
import { cleanSchedule, DEFAULT_SCHEDULE } from '../store/filmSchedule';
import { prefStore } from './prefStore';

type Script = 'live' | 'denied';
let script: Script | null = null;

/** A blank video track, for the fixture's live camera: the design draws an empty dark frame. */
function blankStream(): MediaStream {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 10;
  return canvas.captureStream(0);
}

/** Frame size per quality setting; `ideal`, so a camera that can't reach it opens at its best instead of failing. */
const SIZES: Record<VideoQuality, { width: number; height: number }> = { '720p': { width: 1280, height: 720 }, '1080p': { width: 1920, height: 1080 } };

/** The saved quality, 720p when unset or unreadable (a camera that opens beats one that waits on storage). */
export const qualityPref = prefStore('videoQuality', '720p', (q) => (q === '1080p' ? q : '720p'));
/** When a session asks "Film today?", and the day it was last answered "Not today". */
export const schedulePref = prefStore('filmSchedule', DEFAULT_SCHEDULE, cleanSchedule);
export const skippedPref = prefStore('filmSkipped', '', (v) => (typeof v === 'string' ? v : ''));

const videoQuality = (): Promise<VideoQuality> => qualityPref.ready();

/** The front camera (or the one picked), video only, at the saved quality. Rejects with the browser's error when it is refused or missing. */
export async function openCamera(deviceId?: string): Promise<MediaStream> {
  if (script === 'live') return blankStream();
  if (script === 'denied') throw new DOMException('Camera refused', 'NotAllowedError');
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser has no camera access');
  const { width, height } = SIZES[await videoQuality()];
  const which = deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'user' };
  return navigator.mediaDevices.getUserMedia({ video: { ...which, width: { ideal: width }, height: { ideal: height } }, audio: false });
}

/** The cameras to pick from, once one has opened (browsers name them only then); fixtures have the one. */
export async function cameras(): Promise<{ id: string; name: string }[]> {
  if (script || !navigator.mediaDevices?.enumerateDevices) return [{ id: '', name: 'Camera' }];
  const all = await navigator.mediaDevices.enumerateDevices();
  return all.filter((d) => d.kind === 'videoinput').map((d, i) => ({ id: d.deviceId, name: d.label || `Camera ${i + 1}` }));
}

export function stopCamera(stream: MediaStream) {
  for (const track of stream.getTracks()) track.stop();
}

/** Safari records MP4 only; Chromium and Firefox WebM. The first the browser takes wins. */
const VIDEO_TYPES = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'];

export type Take = {
  /** Ends the take and resolves with its video; rejects when the browser produced nothing. */
  finish: () => Promise<Blob>;
  /** Ends the take and throws it away. */
  discard: () => void;
};

/** Starts filming the camera's stream. Throws when this browser can't record video. */
export function film(stream: MediaStream): Take {
  if (typeof MediaRecorder === 'undefined') throw new Error('This browser can’t record video');
  const mimeType = VIDEO_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  const parts: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  rec.start();
  return {
    finish: () =>
      new Promise((resolve, reject) => {
        rec.onstop = () => (parts.length ? resolve(new Blob(parts, { type: rec.mimeType })) : reject(new Error('The camera recorded nothing')));
        rec.onerror = () => reject(new Error('Recording failed'));
        if (rec.state === 'inactive') rec.onstop(new Event('stop'));
        else rec.stop();
      }),
    discard: () => {
      rec.ondataavailable = null;
      if (rec.state !== 'inactive') rec.stop();
    },
  };
}

/** What to tell the player when the camera did not open, by the browser's error name. */
export function cameraTrouble(e: unknown): string {
  const name = e instanceof Error ? e.name : '';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'This device has no camera the browser can use.';
  // Firefox reports a camera held by another app as AbortError, Chrome and Safari as NotReadableError.
  if (name === 'NotReadableError' || name === 'AbortError') return 'Another app is using the camera. Close it, then try again.';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'The camera did not open. Allow it in the browser’s site settings, then try again.';
  return 'This browser can’t open the camera.';
}

/** Fixture mode only (src/app/fixtures.ts): the camera opens blank, or is refused, without a device. */
export function scriptCamera(next: Script) {
  if (!(import.meta.env.DEV || import.meta.env.MODE === 'fixture')) throw new Error('scriptCamera runs only in fixture mode');
  script = next;
}
