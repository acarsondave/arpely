/* Which microphone to use when the player picked none: headset.ts tells them apart and says why. */
import { findOwn, isHeadset, isOwn, nothingElse, ownMicInstead, type Microphone, type Opened } from './headset';
import { isAlias } from './trackName';

/** A big Android tablet asks for desktop pages and calls itself a Linux computer; the name of its microphone gives it away. */
const onPhone = (list: Microphone[], handheld: boolean) => handheld || list.some((m) => /^speakerphone$/i.test(m.label));

/** What a phone has connected besides its own microphone: the one other thing (headphones, a cable to the guitar), or the headphones among several. */
function connected(list: Microphone[]): string | undefined {
  const others = list.filter((m) => !isAlias(m) && m.label && !isOwn(m.label, true));
  const heard = others.length > 1 ? others.filter((m) => isHeadset(m.label)) : others;
  return heard.length === 1 && list.some((m) => isOwn(m.label, true)) ? heard[0]?.deviceId : undefined;
}

/** The player's pick, while it holds. On a phone its own microphone gives way to whatever is connected: it would take the sound out of that. */
export function pickHolds(list: Microphone[], picked: string | undefined, handheld: boolean): string | undefined {
  const label = list.find((m) => m.deviceId === picked)?.label;
  return label && onPhone(list, handheld) && isOwn(label, true) && connected(list) ? undefined : picked;
}

/** The microphone to use in place of the one that opened, and the name of that one; undefined when what opened should stay. */
export function micInstead(list: Microphone[], opened: Opened, handheld: boolean): { id: string; insteadOf: string } | undefined {
  if (!onPhone(list, handheld)) {
    const move = ownMicInstead(list, opened);
    return move && { id: move.own, insteadOf: move.headset };
  }
  // Android's default follows the headphones by itself, and has no name to go by.
  const label = list.find((m) => m.deviceId === opened.deviceId)?.label || opened.label;
  const id = isAlias(opened) || !isOwn(label, true) ? undefined : connected(list);
  return id === undefined ? undefined : { id, insteadOf: label };
}

/**
 * The same answer before anything opens, so a headset isn't put in call mode only to be left, nor the sound moved off it
 * and back. On a computer it is certain only when every microphone is a headset or the device's own; with anything else
 * connected, the browser's choice is seen first.
 */
export function micAhead(list: Microphone[], handheld: boolean): string | undefined {
  // Android lists stand-ins, and its default already follows the headphones.
  if (onPhone(list, handheld)) return list.some(isAlias) ? undefined : connected(list);
  return nothingElse(list) ? findOwn(list) : undefined;
}

/** A mic Arpely chose may turn out dead. Not a phone's headphones: they can gate a quiet room to nothing, and leaving them takes the sound along. */
export const chosen = (ours: boolean, handheld: boolean) => ({ ours, unproven: ours && !handheld });

/** A phone or tablet, not a laptop with a touch screen. An iPad calls itself a Mac, which has none. */
export const isHandheld = (n: Pick<Navigator, 'maxTouchPoints' | 'userAgent'>) => n.maxTouchPoints > 0 && !/Windows|CrOS|X11/.test(n.userAgent);

/** Firefox's prompt lets the player choose the microphone, and it would ask again for another one, so its choice stands. */
export const FIREFOX = /Firefox\//;
