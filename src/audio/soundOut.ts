/*
 * Whether the sound goes to headphones, so a drill needn't wait to hear its own click from a speaker. Chrome names the
 * output in use. Safari names none, but a phone plays sound where its microphone is, so there the microphone tells.
 */
import { isHeadset, isOwn } from './headset';
import { isAlias } from './trackName';

type Device = Pick<MediaDeviceInfo, 'kind' | 'deviceId' | 'label'>;

/** "Headset earpiece" is how Chrome names an Android phone's own. */
const ON_HEAD = /head(phone|set(?! earpiece))|ear(phone|bud|pod)/i;

/** The name of the headphones the sound goes to; null when it goes to a speaker, or the browser doesn't say. `mic` is the name of the one in use. */
export function headphonesOf(list: readonly Device[], mic: string, handheld: boolean): string | null {
  if (handheld) {
    const others = list.filter((d) => d.kind === 'audioinput' && !isAlias(d) && d.label && !isOwn(d.label, true)).map((d) => d.label);
    if (isOwn(mic, true)) return null;
    // Android's default follows the headphones without naming them.
    return (others.includes(mic) ? mic : others.find((label) => isHeadset(label) || ON_HEAD.test(label))) ?? null;
  }
  const inUse = list.find((d) => d.kind === 'audiooutput' && d.deviceId === 'default')?.label.replace(/^.*? - (?=.)/, '');
  return inUse && (isHeadset(inUse) || ON_HEAD.test(inUse)) ? inUse : null;
}

let name: string | null = null;
/** The headphones the sound goes to, as last read. */
export const headphones = () => name;

let looks = 0;
/** Reads the devices again: when the mic goes live, which is when they get their names, and when one comes or goes. */
export async function lookForHeadphones(mic: string, handheld: boolean) {
  const look = ++looks;
  // A browser that won't list them leaves the drill to find out by ear.
  const list = await navigator.mediaDevices.enumerateDevices().catch(() => []);
  if (look === looks) name = headphonesOf(list, mic, handheld);
}
