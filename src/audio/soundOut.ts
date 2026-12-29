/*
 * Whether the sound goes to headphones, so a drill needn't wait to hear its own click from a speaker. Chrome names the
 * output in use. Safari names none, but a phone plays sound where its microphone is, so there the microphone tells.
 */
import { isHeadset, isOwn } from './headset';
import { isAlias } from './trackName';

type Device = Pick<MediaDeviceInfo, 'kind' | 'deviceId' | 'label'>;

/** "Headset earpiece" is how Chrome names an Android phone's own. */
const ON_HEAD = /head(phone|set(?! earpiece))|ear(phone|bud|pod)/i;
/** On a phone. "Headset Microphone" is an iPhone's name for the one on a cable; wireless ones go by their product's name. */
const ON_WIRE = /\busb\b|\bwired\b|^headset microphone$/i;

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

/** Whether the output in use is known not to be headphones, so an unheard click is only a quiet one. Windows says "Speakers" for the jack too. */
function isLoud(list: readonly Device[], mic: string, handheld: boolean) {
  return handheld ? isOwn(mic, true) : /speakers? \(built-in|hdmi|display/i.test(list.find((d) => d.kind === 'audiooutput' && d.deviceId === 'default')?.label ?? '');
}

/** `devices`: what is connected, by name. */
let now = { name: null as string | null, loud: false, worn: false, silent: false, devices: '' };
const listeners = new Set<() => void>();
const set = (to: Partial<typeof now>) => {
  const was = now;
  now = { ...was, ...to };
  if (now.name !== was.name || now.loud !== was.loud || now.worn !== was.worn || now.silent !== was.silent || now.devices !== was.devices) listeners.forEach((l) => l());
};
/** The headphones the sound goes to, as last read; '' for some the browser doesn't name, null for a speaker. */
export const headphones = () => now.name ?? (now.silent && !now.loud ? '' : null);
/** Whether the mic in use sits in wireless headphones. A phone wearing some always listens there, whatever it calls the mic; on a wire the mic is on the cable. */
export const micIsWorn = () => now.worn;
export const onHeadphones = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
/** A drill's ear couldn't hear its own click, or could: in a browser that names no output that is what tells. */
export const clickUnheard = (is: boolean) => set({ silent: is });
/** Changes when a device comes or goes. A browser may announce a change that isn't one, when the mic opens for instance. */
export const connected = () => now.devices;

let looks = 0;
let looked: Promise<void> = Promise.resolve();
/** Done once the devices in use have been read. */
export const headphonesRead = () => looked;
/** Reads the devices again: when the mic goes live, which is when they get their names, and when one comes or goes. */
export function lookForHeadphones(mic: string, handheld: boolean) {
  return (looked = read(mic, handheld));
}
async function read(mic: string, handheld: boolean) {
  const look = ++looks;
  // A browser that won't list them leaves the drill to find out by ear.
  const list = await navigator.mediaDevices.enumerateDevices().catch(() => []);
  // Overtaken: whoever waits for this look waits for the newer one.
  if (look !== looks) return looked;
  const name = headphonesOf(list, mic, handheld);
  // Without permission they come without names, which tells nothing.
  const devices = list.filter((d) => d.label && d.kind !== 'videoinput').map((d) => `${d.kind} ${d.label}`).sort().join('\n') || now.devices;
  set({ name, devices, loud: isLoud(list, mic, handheld), worn: handheld ? name !== null && !ON_WIRE.test(name) : isHeadset(mic), silent: now.silent && devices === now.devices });
}
