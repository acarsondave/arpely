/*
 * The delay of each pair of headphones, measured once and kept on this device (HeadphoneCheck). A pair is the headphones
 * and the mic together, because the figure is the whole way round: out to the ear and back in.
 */
import { useSyncExternalStore } from 'react';
import { getPref, setPref } from '../store/prefs';
import { audioInput } from './browser';
import { toTheEar } from './headphoneDelay';
import { connected, headphones, headphonesRead, micIsWorn, onHeadphones } from './soundOut';

type Delays = Record<string, number | null>;
/** Kept for good. */
let delays: Delays = {};
/** Kept until a device comes or goes, for wireless headphones without a name of their own: the next pair has the same one. */
let sitting: Delays = {};
const NAMELESS = /^(bluetooth (headset|headphones?))?\|/i;
/** Until the kept ones are read, no pair can be told to be new. */
let known = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

const load = getPref('headphoneDelays').then(
  (kept) => {
    delays = { ...kept, ...delays };
  },
  // Unread, every pair counts as new: the check is offered again.
  (err: unknown) => console.warn('The headphones’ delays could not be read.', err),
).then(() => {
  known = true;
  tell();
});
let seen = connected();
onHeadphones(() => {
  if (connected() === seen) return;
  seen = connected();
  sitting = {};
});
const delayOf = (pair: string) => (NAMELESS.test(pair) ? sitting : delays)[pair];

/** The key the pair in use is kept under; null on a speaker or with the mic off. */
export function pairInUse(): string | null {
  const name = headphones();
  if (name === null) return null;
  const mic = audioInput.getState();
  return mic.status === 'live' ? `${name}|${mic.device}` : null;
}

/** Seconds measured for the pair in use; null on a speaker, for a new pair, or a skipped one. */
export const measuredDelay = () => delayOf(pairInUse() ?? '') ?? null;

type Told = { latency: () => number | null };

/** Seconds from a click being booked to a note played on it reaching the mic: measured, or as the browser says. */
export const roundTrip = (graph: Told) => measuredDelay() ?? graph.latency();

/** Seconds from a click being booked to the player hearing it, for what the screen shows. */
export function wayToEar(graph: Told): number | null {
  const all = measuredDelay();
  if (all === null) return graph.latency();
  return toTheEar(all, graph.latency(), micIsWorn());
}

/** Whether headphones are in use that were neither measured nor skipped. */
export const isNewPair = () => {
  const pair = pairInUse();
  return known && pair !== null && delayOf(pair) === undefined;
};

/** Done once the devices and the kept delays have been read, so isNewPair can be trusted. */
export const pairsRead = () => Promise.all([load, headphonesRead()]);

export function keepDelay(pair: string, delay: number | null): Promise<void> {
  const short = NAMELESS.test(pair);
  if (short) sitting = { ...sitting, [pair]: delay };
  else delays = { ...delays, [pair]: delay };
  tell();
  return short ? Promise.resolve() : setPref('headphoneDelays', delays);
}

function subscribe(l: () => void) {
  listeners.add(l);
  const stops = [onHeadphones(l), audioInput.subscribe(l)];
  return () => {
    listeners.delete(l);
    stops.forEach((stop) => stop());
  };
}
/** Whether the sound goes to headphones, as far as the browser says or a drill found out by ear. */
export const useOnHeadphones = () => useSyncExternalStore(onHeadphones, () => headphones() !== null, () => false);
export const useNewPair = () => useSyncExternalStore(subscribe, isNewPair, () => false);
export const usePairInUse = () => useSyncExternalStore(subscribe, pairInUse, () => null);
export const useMeasuredDelay = () => useSyncExternalStore(subscribe, measuredDelay, () => null);
