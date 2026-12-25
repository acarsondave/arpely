/*
 * Wireless headphones and the microphone. Opening a headset's microphone puts the headphones in call mode: the sound
 * turns thin and arrives at 8 to 24 kHz, and it hears the room worse than the phone or computer does. So a headset the
 * browser opened by itself is swapped for the device's own microphone. Browsers don't say what kind a microphone is;
 * its name and sample rate are all there is to go on.
 */
import { isAlias } from './trackName';

export type Microphone = Pick<MediaDeviceInfo, 'deviceId' | 'label'>;
type Opened = { deviceId?: string; label: string; sampleRate?: number };

/** Chrome adds "(Bluetooth)", Windows "Hands-Free"; Safari gives only the product's name. */
const WIRELESS = /bluetooth|hands-?free|airpods|earbuds|\bbuds\b|\bbeats\b|\bW[HF]-\d/i;
/** Chrome ends a USB device's name with its ids: "(046d:0825)". */
const WIRED = /\busb\b|\bwired\b|webcam|camera|\([\da-f]{4}:[\da-f]{4}\)/i;
const isHeadset = (label: string) => WIRELESS.test(label) && !WIRED.test(label);
/** Call mode never runs faster than this; a wired microphone rarely runs this slow. */
const CALL_RATE = 24_000;

/** The device's own microphone, best name first. "Speakerphone" and "Headset earpiece" are how Chrome names an Android phone's. */
const OWN = [/built-?in|internal/i, /macbook|imac/i, /^speakerphone$/i, /^headset earpiece$/i, /microphone array|mic\w* \(.*realtek/i];
/** An iPhone near a Mac is listed there too, so these count only on the phone or tablet itself. */
const OWN_HANDHELD = [/iphone|ipad/i];
/** Shares a name with the built-in sound but isn't its microphone: a jack, or the computer's own output. */
const NOT_OWN = /external|headset(?! earpiece)|headphone|monitor of|stereo mix/i;

const ownNames = (handheld: boolean) => (handheld ? [...OWN_HANDHELD, ...OWN] : OWN);
const isOwn = (label: string, handheld: boolean) => !isHeadset(label) && !NOT_OWN.test(label) && ownNames(handheld).some((name) => name.test(label));

function findOwn(list: Microphone[], handheld: boolean): string | undefined {
  const own = list.filter((m) => !isAlias(m) && isOwn(m.label, handheld));
  for (const name of ownNames(handheld)) {
    const found = own.find((m) => name.test(m.label));
    if (found) return found.deviceId;
  }
  return undefined;
}

/** A headset is connected, and besides it there is only the device's own. */
function nothingElse(list: Microphone[], handheld: boolean): boolean {
  const real = list.filter((m) => !isAlias(m));
  return real.some((m) => isHeadset(m.label)) && real.every((m) => isHeadset(m.label) || isOwn(m.label, handheld));
}

/** The device's own microphone, and the name of the wireless headset that opened instead of it; undefined when what opened should stay. */
export function ownMicInstead(list: Microphone[], opened: Opened, handheld: boolean): { own: string; headset: string } | undefined {
  // Chrome names the default "Default - Scarlett 2i2"; Android's says only "Default".
  const named = isAlias(opened) && opened.label.includes(' - ');
  const slow = !!opened.sampleRate && opened.sampleRate <= CALL_RATE && !WIRED.test(opened.label);
  // An interface being recorded stays, even once headphones have become the new default.
  if (named && !slow && !isHeadset(opened.label) && !isOwn(opened.label, handheld)) return undefined;
  // The list is newer than the track: the default is renamed when the system's choice changes.
  const label = list.find((m) => m.deviceId === opened.deviceId)?.label || opened.label;
  if (isOwn(label, handheld)) return undefined;
  const hidden = isAlias(opened) && !named && nothingElse(list, handheld);
  const own = isHeadset(label) || slow || hidden ? findOwn(list, handheld) : undefined;
  return own === undefined ? undefined : { own, headset: label };
}

/**
 * The same answer before anything opens, so a headset isn't put in call mode only to be left. Certain only when every
 * microphone is a headset or the device's own; with anything else connected, the browser's choice is seen first.
 */
export function ownMicAhead(list: Microphone[], handheld: boolean): string | undefined {
  return nothingElse(list, handheld) ? findOwn(list, handheld) : undefined;
}
