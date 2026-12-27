/*
 * iPhones mute Web Audio while the phone is on silent, unless the page says its sound is playback (Safari 16.4+;
 * WebKit bug 237322). Playback also pauses the player's own music and ends a live mic track, so it is claimed only
 * when something is about to play, and never while the mic is on: Safari then plays through the silent switch anyway.
 * A Mac has no silent switch and Safari there routes playback differently, so only touch devices claim it.
 */
type Session = { type: 'auto' | 'playback' };
const session = () =>
  typeof navigator === 'undefined' || !navigator.maxTouchPoints ? undefined : (navigator as Navigator & { audioSession?: Session }).audioSession;

let mic = false;
let uses = 0;
/** How many times the mic has been turned on: the browser may have moved the page's sound each time. */
export const micUses = () => uses;
export const micIsOn = () => mic;
const micWatchers = new Set<() => void>();
/** Calls `cb` when the mic is about to turn on. Returns the unsubscribe. */
export function onMic(cb: () => void): () => void {
  micWatchers.add(cb);
  return () => void micWatchers.delete(cb);
}
/** A sound has claimed the speaker since it was last freed: taken up again when the mic goes off mid-line. */
let claimed = false;

function apply() {
  const s = session();
  const type = claimed && !mic ? 'playback' : 'auto';
  if (s && s.type !== type) s.type = type;
}

/** Call right before playing a sound, so it's heard with the phone on silent. */
export function claimSpeaker() {
  claimed = true;
  apply();
}

/** Why nothing is heard: no Web Audio, an output that won't start, or notes that didn't load. */
export class SoundProblem extends Error {
  constructor(why: keyof typeof SAYS, options?: ErrorOptions) {
    super(SAYS[why], options);
  }
}
const SAYS = {
  unsupported: 'This browser can’t play sound.',
  stuck: 'Sound didn’t start. Check your speaker or headphones, or try another browser.',
  load: 'The guitar didn’t load. Check your connection, then try again.',
  mic: 'Turn the mic off to hear this.',
};

/** What to show when a sound failed to start. */
export const soundProblem = (err: unknown): string => (err instanceof SoundProblem ? err.message : SAYS.stuck);

/** A Bluetooth speaker can take a second or two to wake; past this the output isn't coming. */
const START_MS = 2500;
const POLL_MS = 10;

/**
 * Claims the speaker and starts `c`, waiting until its clock moves: a browser can say a context is running while
 * its output stands still, or never answer the resume, and either would play in silence. Rejects with a SoundProblem.
 */
export async function startSpeaker(c: AudioContext): Promise<void> {
  claimSpeaker();
  let refused: unknown;
  if (c.state !== 'running') c.resume().catch((err: unknown) => (refused = err ?? true));
  const from = c.currentTime;
  for (const end = performance.now() + START_MS; performance.now() < end && !refused; ) {
    if (c.state === 'running' && c.currentTime > from) return;
    await new Promise((done) => setTimeout(done, POLL_MS));
  }
  throw new SoundProblem('stuck', { cause: refused });
}

/** Call when the sounds are over: the player's own music may mix with the page again. */
export function freeSpeaker() {
  claimed = false;
  apply();
}

/** Follows the mic, told before it is asked for: Safari refuses it to a page that claims playback. */
export function micOn(on: boolean) {
  const turnedOn = on && !mic;
  mic = on;
  if (turnedOn) {
    uses++;
    micWatchers.forEach((cb) => cb());
  }
  apply();
}
