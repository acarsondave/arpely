/*
 * The coach's voice: recorded takes of scripts/coach/lines.json. Clips are fetched (the service worker keeps them for
 * offline) and decoded into this module's own context, which a touch unlocks for Safari. It never opens the mic nor
 * plays during a drill: callers speak on the intro, rest and summary, and call stopCoach() when a drill starts.
 */

import { coachVoice } from '../app/coachVoice';
import { activeVoice, isChecked, onVoiceChange } from '../app/coachVoices';
import { readClip, readManifest, type Manifest, type Take } from './coachFiles';
import { BETWEEN_MS, FADE_SEC, GRACE_MS, KEEP, LATE_MS, LEAD_MS, RECENT, WAIT_MS } from './coachTiming';
import { claimSpeaker, freeSpeaker } from './speaker';
import { cutShort } from './tail';

/** The folder of the voice in use (src/app/coachVoices.ts): the chosen one once saved, else the app's. */
let voice = '';
let manifest: Manifest | null = null;
let loading: Promise<void> | null = null;
let ctx: AudioContext | null = null;
/** The context once a tap has made it: clips fetched before then wait for it to be decoded. */
let begin: (c: AudioContext) => void;
const begun = new Promise<AudioContext>((ok) => (begin = ok));
/** A resume() still settling: Safari starts the context a beat after the touch that asked, over a second on a busy device. */
let resuming = false;
let givingUp: ReturnType<typeof setTimeout> | undefined;
/** What's playing, from and until when on the context's clock (no start before it is scheduled, no end for a sample). */
let playing: { gain: GainNode; sources: AudioBufferSourceNode[]; from: number; until: number } | null = null;
/** A voice change that landed mid-line: applied once the line is over, so it never cuts one off. */
let held = false;
const recent = new Map<string, number[]>();
/** Takes chosen ahead by prepare(), said by the next say() of their situation. */
const chosen = new Map<string, Take>();
/** What the last prepare() asked for before the first tap or the line list was there: asked again as each lands, since the voice can change until then. */
let asked: (() => string[]) | null = null;
const decoded = new Map<string, Promise<AudioBuffer>>();

/**
 * Safari starts an AudioContext only inside a user activation, and WebKit has honoured some touch events and not others,
 * so every kind of tap tries. The listeners stay until the context runs, and come back when iOS suspends or interrupts it.
 */
const UNLOCK = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;
/** A tap only starts audio when the coach can speak, so someone with the voice off never runs it for the coach. */
const unlock = () => wakeCoach(false);
/** Starts (or restarts) the coach's audio from inside a tap: `force` for a sample, or the tap turning the voice on. */
export function wakeCoach(force = true) {
  if (!force && !coachVoice.get()) return;
  if (!ctx) begin((ctx = new AudioContext()));
  if (asked) prepare(asked);
  const c = ctx;
  c.onstatechange ??= () => {
    resuming = false;
    listen(c.state !== 'running');
  };
  if (c.state === 'running') return;
  // Every event of a tap asks, even while an earlier ask is pending: an iPhone leaves the one from pointerdown
  // unanswered after a few idle seconds, and only the end of the tap counts.
  resuming = true;
  clearTimeout(givingUp);
  c.resume()
    .catch((err: unknown) => console.warn('Coach voice: the browser would not start audio.', err))
    .finally(() => (resuming = false));
  // iOS can leave resume() unsettled through an interruption: say() stops counting on it.
  givingUp = setTimeout(() => (resuming = false), 1000);
}
function listen(on: boolean) {
  for (const type of UNLOCK) (on ? addEventListener : removeEventListener)(type, unlock, true);
}

/** Reads the voice's manifest once. Until it has, the coach is quiet and callers time on their stand-in. */
export function loadCoach(): Promise<void> {
  const dir = voice;
  if (!dir) return Promise.resolve();
  loading ??= readManifest(dir)
    .then((m) => {
      if (dir !== voice) return;
      manifest = m;
      if (asked) prepare(asked);
    })
    .catch((err: unknown) => {
      // Offline before the first save, or a broken deploy: the session runs silent rather than not at all.
      console.warn('Coach voice: no line list, so the coach stays quiet.', err);
      if (dir === voice) loading = null;
    });
  return loading;
}

const speaking = () => !!playing && !!ctx && ctx.currentTime < playing.until;

/**
 * Follows the voice in use: a new one starts fresh, with its own lines and takes. Held while a line plays (the
 * storage read can land after the intro has begun) and applied when it ends, or at the next prepare().
 */
function follow() {
  const next = activeVoice()?.dir ?? '';
  held = false;
  if (next === voice) return;
  if (speaking()) return hold();
  stopCoach();
  voice = next;
  manifest = null;
  loading = null;
  recent.clear();
  chosen.clear();
  decoded.clear();
  void loadCoach();
}

let waiting: ReturnType<typeof setTimeout> | undefined;
/** Keeps a voice change for when the line ends, checking again then (the audio clock can lag the wall clock). */
function hold() {
  held = true;
  clearTimeout(waiting);
  const left = playing && ctx ? playing.until - ctx.currentTime : Infinity;
  if (Number.isFinite(left)) waiting = setTimeout(release, Math.max(0, left) * 1000 + 50);
}

/** Applies a held voice change; follow() holds it again if a line is still playing. */
function release() {
  if (held) follow();
}

if (typeof window !== 'undefined' && typeof AudioContext !== 'undefined') {
  listen(true);
  // Read at boot, not when a session mounts: a session's first intro is timed in its first render.
  follow();
  // Either read can be the last thing lines asked for before a tap were waiting on.
  const again = () => asked && prepare(asked);
  onVoiceChange(() => (follow(), again()));
  coachVoice.subscribe(again);
}

/** Whether the voice in use has a line: value lines (`best_count-23`) fall back to a general one where it hasn't. */
export const has = (key: string) => !!manifest?.lines[key]?.length;

function pick(key: string): Take | null {
  const ahead = chosen.get(key);
  if (ahead) {
    chosen.delete(key);
    return ahead;
  }
  const takes = manifest?.lines[key];
  if (!takes?.length) return null;
  const last = recent.get(key) ?? [];
  const pool = takes.filter(([t]) => !last.includes(t));
  const from = pool.length ? pool : takes;
  const choice = from[Math.floor(Math.random() * from.length)] ?? takes[0];
  if (!choice) return null;
  recent.set(key, takes.length > 1 ? [...last, choice[0]].slice(-Math.min(RECENT, takes.length - 1)) : []);
  return choice;
}

function clip(name: string): Promise<AudioBuffer> {
  let p = decoded.get(name);
  if (!p) {
    p = Promise.all([readClip(voice, name), begun]).then(([data, c]) => c.decodeAudioData(data));
    p.catch(() => decoded.get(name) === p && decoded.delete(name));
  }
  decoded.delete(name);
  decoded.set(name, p);
  for (const old of decoded.keys()) if (decoded.size > KEEP) decoded.delete(old);
  return p;
}

/**
 * Chooses and loads the takes the next say() of these situations will use, so a line that is coming starts on time
 * instead of waiting on the network, even when that say() comes from the first tap. Which line it is can depend on the voice, so `lines` is asked again once its list lands.
 */
export function prepare(lines: () => string[]) {
  release();
  asked = manifest && ctx ? null : lines;
  // Before a tap, only once the voice and whether it's on are read: a coach that is off, or a voice about to change, loads nothing.
  if (!manifest || !(ctx || (isChecked() && coachVoice.isKnown() && coachVoice.get()))) return;
  for (const key of lines()) {
    const take = chosen.get(key) ?? pick(key);
    if (!take) continue;
    chosen.set(key, take);
    clip(`${key}-${take[0]}`).catch(() => undefined); // Its say() reports the failure.
  }
}

/** How long a sample waits for the browser to allow sound before giving up. */
const RESUME_MS = 1000;

/**
 * Plays a voice's sample line (Settings), voice on or off; calls `done` when it ends, is stopped or fails. A voice
 * not on this device is streamed with a query on the address, so the service worker doesn't keep what was only
 * listened to; a stored one plays its own file, offline too.
 */
export function previewVoice(dir: string, name: string, stored: boolean, done: () => void) {
  stopCoach();
  claimSpeaker();
  wakeCoach();
  const c = ctx;
  if (!c) return done();
  const gain = c.createGain();
  gain.connect(c.destination);
  const mine = { gain, sources: [] as AudioBufferSourceNode[], from: Infinity, until: Infinity };
  playing = mine;
  // A sample that ends by itself rests the audio (Settings has no session to end it); one stopped is rested by
  // whoever stopped it, so a late end never suspends what came after.
  const end = () => {
    if (playing === mine) sleepCoach();
    done();
  };
  fetch(`/coach/${dir}/${name}.m4a${stored ? '' : '?preview'}`)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${name}: ${r.status}`))))
    .then((data) => c.decodeAudioData(data))
    .then(async (buffer) => {
      // A source started on a suspended context never plays or ends, which would leave the button on Stop.
      if (c.state !== 'running') await Promise.race([c.resume(), new Promise((r) => setTimeout(r, RESUME_MS))]);
      if (playing !== mine || c.state !== 'running') return end();
      const src = c.createBufferSource();
      src.buffer = buffer;
      src.connect(gain);
      src.onended = end;
      src.start((mine.from = c.currentTime));
      mine.sources.push(src);
    })
    .catch((err: unknown) => {
      console.warn('Coach voice: the sample did not play.', err);
      end();
    });
}

/**
 * Ends the coach's part in a session: stops the line and suspends audio until the next tap. Not between lines:
 * iOS restarts a suspended context only inside a tap, and a rest's or intro's line comes without one.
 */
export function sleepCoach() {
  stopCoach();
  release();
  // After the fade, so the line's tail isn't frozen mid-sample to play on the next tap; not if a line began since.
  setTimeout(() => {
    if (playing) return;
    freeSpeaker();
    if (ctx?.state === 'running') ctx.suspend().catch(() => undefined);
  }, FADE_SEC * 1000 + 20);
}

/** Stops anything the coach is saying, with a short fade. */
export function stopCoach() {
  if (!playing || !ctx) return;
  if (speaking() && ctx.currentTime >= playing.from) cutShort(ctx.outputLatency);
  const { gain, sources } = playing;
  playing = null;
  gain.gain.setTargetAtTime(0, ctx.currentTime, FADE_SEC / 3);
  for (const s of sources) s.stop(ctx.currentTime + FADE_SEC);
}

/**
 * Says one take of each situation, back to back, and returns how long to wait before what follows, in ms: the
 * lead, the lines and a pause after each. 0 when the coach can't speak (no manifest, or audio not unlocked).
 * The lines are fetched and decoded together and only then scheduled, from the end of the lead, so none can
 * drift into the next or past the time returned; if they aren't ready by then, the coach skips them and calls
 * `skipped`, so the caller can stop waiting on silence. A line that fails to load is skipped alone.
 * `room` is how long nothing else follows, in ms (a rest): lines slow to load may start late if they still end inside it.
 * `late` is for a caller that can wait: told how late the lines start, in ms, always before the time returned is up,
 * it moves what follows by as much.
 */
export function say(keys: string[], { skipped, late, room = 0 }: { skipped?: (() => void) | undefined; late?: ((ms: number) => void) | undefined; room?: number } = {}): number {
  stopCoach();
  // Nothing is playing, so a held voice change needn't wait.
  const quiet = () => (release(), 0);
  if (!manifest || !ctx || !(ctx.state === 'running' || resuming)) return quiet();
  const c = ctx;
  const lines = keys.flatMap((key) => {
    const p = pick(key);
    return p ? [{ name: `${key}-${p[0]}`, ms: p[1] }] : [];
  });
  if (!lines.length) return quiet();
  claimSpeaker();
  const total = LEAD_MS + lines.reduce((sum, l) => sum + l.ms + BETWEEN_MS, 0);
  const gain = c.createGain();
  gain.connect(c.destination);
  const grace = Math.max(GRACE_MS, Math.min(LATE_MS, room - total), late ? Math.min(WAIT_MS, total - LEAD_MS - BETWEEN_MS) : 0);
  // Until it loads, counts how late it may be (the pause after it covers the usual grace), so a voice change can't cut a line still on its way.
  const mine = { gain, sources: [] as AudioBufferSourceNode[], from: Infinity, until: c.currentTime + (total + grace - GRACE_MS) / 1000 };
  playing = mine;
  // A change held through what this line cut short waits for this line too: following it now would mean silence
  // while the new voice's line list loads. A sample had no end to wait for, so the wait is set again here.
  if (held) hold();
  const due = performance.now() + LEAD_MS;
  // The tap that starts the audio can be the one that says this, and the clips can be ready before it is running.
  const awake = c.state === 'running' ? null : new Promise((ok) => {
    c.addEventListener('statechange', () => c.state === 'running' && ok(null));
    setTimeout(ok, LEAD_MS + grace);
  });
  void Promise.all([Promise.allSettled(lines.map((l) => clip(l.name))), awake]).then(([loaded]) => {
    if (playing !== mine) return; // Stopped or replaced while loading.
    const over = performance.now() - due;
    if (over > grace || c.state !== 'running' || loaded.every((r) => r.status === 'rejected')) {
      console.warn(`Coach voice: not ready in time (${c.state}, ${Math.round(over)} ms late), so it stayed quiet.`);
      playing = null;
      return skipped?.();
    }
    // A line that failed to load leaves its slot silent; the others keep theirs.
    let at = c.currentTime + Math.max(0, -over) / 1000;
    mine.until = (mine.from = at) + (total - LEAD_MS) / 1000;
    if (held) hold(); // Its end is known now: don't wait out the longer guess.
    if (over > 0) late?.(over);
    loaded.forEach((r, i) => {
      if (r.status === 'fulfilled') {
        const src = c.createBufferSource();
        src.buffer = r.value;
        src.connect(gain);
        src.start(at);
        mine.sources.push(src);
      } else console.warn('Coach voice: a line did not load, so the coach skipped it.', r.reason);
      at += ((lines[i]?.ms ?? 0) + BETWEEN_MS) / 1000;
    });
  });
  return total;
}
