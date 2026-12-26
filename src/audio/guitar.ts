/* The guitar the app plays to the player: recorded CC0 notes (built by scripts/build-samples.mjs), every third
   fret of each string at two strengths, pitch-shifted to the frets between. Output only: it never touches the mic. */
import type { GuitarKind } from '../store/prefTypes';
import { openOutput } from './output';
import { SoundProblem } from './speaker';

/**
 * A recorded note: its string (tab order, 0 = high e), key, and measured tuning against equal temperament in cents.
 * Layer 0 is a medium stroke and 1 a hard one, except on the electric, whose layers are two takes of one stroke.
 */
type Zone = { s: number; key: number; layer: number; cents: number };

/** A note to play. Without a string it's taken on the thinnest one that reaches it, as in first position. */
export type Want = { midi: number; s?: number; hard?: boolean };

/** Open strings in tab order. */
const OPEN = [64, 59, 55, 50, 45, 40];

const recordings = () => import('./recordings').catch((cause: unknown) => { throw new SoundProblem('load', { cause }); });

/** The recordings of every guitar but `kind`, which the offline save leaves out (src/app/offline.ts). */
export const otherGuitars = async (kind: GuitarKind) =>
  Object.entries((await recordings()).FILES).flatMap(([path, url]) => (path.startsWith(`./samples/${kind}/`) ? [] : [url]));

/** Letting a note go fades it over this rather than cutting it: a cut mid-wave clicks. */
const RELEASE_SEC = 0.08;

const idOf = (z: Zone) => `${z.s}-${z.key}-${z.layer}`;

/**
 * The recorded note to bend into the wanted one and the playback rate that lands it in tune. A string away counts for a
 * little more than a fret, since the same pitch sounds darker on a thicker string. On a tie the note above, since
 * bending down keeps a guitar's body where bending up thins it.
 */
export function zoneFor(zones: readonly Zone[], { midi, s, hard = false }: Want): { zone: Zone; rate: number } {
  const string = s ?? OPEN.findIndex((o) => o <= Math.round(midi));
  const cost = (z: Zone) => Math.abs(z.key - midi) + 1.2 * Math.abs(z.s - string) + (z.key < midi ? 0.1 : 0) + (z.layer === Number(hard) ? 0 : 0.01);
  const zone = zones.reduce((best, z) => (cost(z) < cost(best) ? z : best));
  return { zone, rate: 2 ** ((midi - zone.key - zone.cents / 100) / 12) };
}

/** Opus where the browser decodes it, MP3 where it doesn't (older Safari); learned from the first decode. */
let opus: boolean | null = null;
/** Kept across contexts, since output.ts may replace the one that decoded them. */
const decoded = new Map<string, Promise<AudioBuffer>>();

async function decode(c: BaseAudioContext, kind: GuitarKind, note: string): Promise<AudioBuffer> {
  const { FILES } = await recordings();
  const bytes = async (ext: string) => {
    const url = FILES[`./samples/${kind}/${note}.${ext}`];
    if (!url) throw new Error(`No ${kind} guitar note ${note}.${ext}`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Guitar sound didn’t load (${res.status})`);
    return res.arrayBuffer();
  };
  if (opus !== false) {
    // A failed fetch throws from here: it says nothing about the codec, so it never switches to MP3.
    const data = await bytes('webm');
    try {
      const buf = await c.decodeAudioData(data);
      opus = true;
      return buf;
    } catch (err) {
      if (opus === true) throw err;
      opus = false;
    }
  }
  return c.decodeAudioData(await bytes('mp3'));
}

function buffer(c: BaseAudioContext, kind: GuitarKind, note: string): Promise<AudioBuffer> {
  const id = `${kind}/${note}`;
  let p = decoded.get(id);
  if (!p) {
    p = decode(c, kind, note);
    // A failure isn't cached, so the next tap tries again.
    p.catch(() => decoded.delete(id));
    decoded.set(id, p);
  }
  return p;
}

/**
 * The file type this browser's guitar plays, so the offline fill (src/app/offline.ts) saves only those notes.
 * Before any drill has played, one note is decoded to learn it. Rejects when that note can't be fetched.
 */
export async function guitarCodec(): Promise<'webm' | 'mp3'> {
  const first = (await recordings()).ZONES.acoustic[0];
  if (opus === null && first) await decode(new OfflineAudioContext(1, 1, 44_100), 'acoustic', idOf(first));
  return opus ? 'webm' : 'mp3';
}

/** A sounding note. Times are on the context's clock. */
export type Voice = {
  /** Lets it go at `at` (now when omitted), fading over `fade` seconds. The earliest release counts. */
  release: (at?: number, fade?: number) => void;
};

/** How a hand sounds a note, beyond its pitch and loudness. */
type Touch = Omit<Want, 'midi'> & {
  /** Hammered on or pulled off: the note starts past the pick's attack. */
  slurred?: boolean;
  /** Lowpass in Hz, for a string damped by the hand. */
  dull?: number;
};

/** A voice whose pitch can still move, for the score player (player.ts). */
export type Held = Voice & {
  /** Moves the pitch to `semis` from the plucked note, starting at `at` and arriving `over` seconds later. */
  glide: (at: number, semis: number, over: number) => void;
  /** Wavers the pitch up to `semis` above where it is, from `at` for `sec`. */
  waver: (at: number, sec: number, semis: number) => void;
  /** Takes back a release that hasn't come yet. */
  hold: () => void;
  /** Drops the moves still to come and puts the pitch `semis` from the plucked note. */
  settle: (semis: number) => void;
  /** Takes back a note that hasn't started. */
  cancel: () => void;
};

export type Guitar = {
  /** Plucks `midi` at `when` on the context's clock, at `gain` (1 = the levelled sample). */
  pluck: (out: AudioNode, midi: number, when: number, gain?: number, touch?: Touch) => Voice;
};
export type HeldGuitar = { pluck: (...args: Parameters<Guitar['pluck']>) => Held };

/** Every note up to E6 at one strength: what a drill can ask for before it knows its question. */
const DRILL_NOTES: readonly Want[] = Array.from({ length: 49 }, (_, i) => ({ midi: 40 + i }));
/** Where a slurred note starts, past the pick's click, and how long it takes to rise. */
const SLUR_SKIP_SEC = 0.06;
const SLUR_RISE_SEC = 0.012;
const VIBRATO_HZ = 5.2;

/** The recorded notes `wants` are played from, with both of the electric's takes so repeats can take turns. */
async function zonesFor(kind: GuitarKind, wants: readonly Want[]): Promise<Zone[]> {
  const all: readonly Zone[] = (await recordings()).ZONES[kind];
  const used = wants.map((w) => zoneFor(all, w).zone);
  return all.filter((z) => used.some((u) => u === z || (kind === 'electric' && u.s === z.s && u.key === z.key)));
}

/**
 * The `kind` guitar on context `c`, with the recorded notes `wants` needs decoded (once per page), so what it was
 * loaded for plays at once. Rejects when none can be fetched or decoded, so the caller can say it can't play.
 */
export async function loadGuitar(c: BaseAudioContext, kind: GuitarKind, wants: readonly Want[] = DRILL_NOTES): Promise<HeldGuitar> {
  const all = await zonesFor(kind, wants);
  const loaded = await Promise.allSettled(all.map((z) => buffer(c, kind, idOf(z))));
  // A note that didn't load (offline before it was saved, storage cleared, a bad decode) is played by its
  // nearest neighbour bent further, so the drill carries on; the next load tries it again (buffer above).
  const ready = new Map<Zone, AudioBuffer>();
  all.forEach((z, i) => {
    const r = loaded[i];
    if (r?.status === 'fulfilled') ready.set(z, r.value);
  });
  if (!ready.size) throw new SoundProblem('load', { cause: (loaded[0] as PromiseRejectedResult).reason });
  const lost = all.filter((z) => !ready.has(z)).map(idOf);
  if (lost.length) console.warn(`Guitar notes ${lost.join(', ')} didn’t load; their neighbours play them.`, loaded.find((r) => r.status === 'rejected'));
  const zones = [...ready.keys()];
  let take = false;
  return {
    pluck(out, midi, when, gain = 1, { s, hard, slurred = false, dull } = {}) {
      take = !take;
      const { zone, rate } = zoneFor(zones, { midi, s, hard: kind === 'electric' ? take : hard });
      const buf = ready.get(zone);
      if (!buf) throw new Error(`Guitar note ${midi} wasn’t loaded`);
      const src = new AudioBufferSourceNode(c, { buffer: buf, playbackRate: rate });
      const env = new GainNode(c, { gain });
      if (slurred) {
        env.gain.setValueAtTime(0, when);
        env.gain.linearRampToValueAtTime(gain, when + SLUR_RISE_SEC);
      }
      (dull ? src.connect(new BiquadFilterNode(c, { type: 'lowpass', frequency: dull })) : src).connect(env).connect(out);
      src.start(when, slurred ? SLUR_SKIP_SEC : 0);
      src.onended = () => env.disconnect();
      let end = Infinity;
      let bent = 0;
      return {
        release(at = c.currentTime, fade = RELEASE_SEC) {
          const t = Math.max(at, slurred ? when + SLUR_RISE_SEC : when);
          if (t >= end) return;
          end = t;
          env.gain.cancelScheduledValues(t);
          env.gain.setValueAtTime(gain, t);
          // Down to -70 dB by the stop, so the stop itself is silent.
          env.gain.setTargetAtTime(0, t, fade / 8);
          src.stop(t + fade);
        },
        hold() {
          if (end === Infinity) return;
          env.gain.cancelScheduledValues(end);
          src.stop(when + buf.duration * 4);
          end = Infinity;
        },
        settle(semis) {
          src.playbackRate.cancelScheduledValues(c.currentTime);
          src.playbackRate.setValueAtTime(rate * 2 ** (semis / 12), c.currentTime);
          bent = semis;
        },
        glide(at, semis, over) {
          src.playbackRate.setValueAtTime(rate * 2 ** (bent / 12), at);
          src.playbackRate.exponentialRampToValueAtTime(rate * 2 ** (semis / 12), at + over);
          bent = semis;
        },
        waver(at, sec, semis) {
          const n = Math.max(2, Math.ceil(sec * 60));
          const up = (i: number) => (semis / 2) * (1 - Math.cos((2 * Math.PI * VIBRATO_HZ * i * sec) / (n - 1)));
          src.playbackRate.setValueCurveAtTime(Float32Array.from({ length: n }, (_, i) => rate * 2 ** ((bent + up(i)) / 12)), at, sec);
        },
        cancel() {
          env.disconnect();
          src.stop();
        },
      };
    },
  };
}

/** A stroke's gap between strings, in seconds: drawn per stroke so no two strums are alike. */
const GAP_MIN_SEC = 0.01;
const GAP_SPREAD_SEC = 0.008;
/** Each string lands up to this much late of its even place, and up to this much softer. */
const JITTER_SEC = 0.003;
const VELOCITY_SPREAD = 0.15;

/**
 * Strums `strings` (one MIDI note per string, low to high; null for a string the pick misses) starting at
 * `when`: a down stroke from the low string, an up stroke from the high one, each string a little apart and
 * a little uneven, as a hand plays it. A string still ringing in `ringing` (same index) is let go as the
 * pick reaches it, as a real strum damps it; one the pick misses rings on. Returns the voices by string
 * index, to pass as `ringing` to the next stroke.
 */
export function strum(
  guitar: Guitar,
  out: AudioNode,
  strings: readonly (number | null)[],
  when: number,
  dir: 'down' | 'up',
  gain: number,
  ringing: readonly (Voice | undefined)[] = [],
): (Voice | undefined)[] {
  const gap = GAP_MIN_SEC + Math.random() * GAP_SPREAD_SEC;
  const order = strings.flatMap((m, i) => (m === null ? [] : [i]));
  if (dir === 'up') order.reverse();
  const voices: (Voice | undefined)[] = [...ringing];
  order.forEach((s, k) => {
    const at = when + k * gap + Math.random() * JITTER_SEC;
    ringing[s]?.release(at);
    voices[s] = guitar.pluck(out, strings[s] as number, at, gain * (1 - Math.random() * VELOCITY_SPREAD), { s: strings.length - 1 - s });
  });
  return voices;
}

/** Decoding needs no speaker, so a guitar can load before the first press. */
const decoder = () => new OfflineAudioContext(1, 1, 48_000);

/** Loads the `kind` guitar, or what `wants` needs of it, ahead of the first press, which reports any failure. */
export function warmGuitar(kind: Promise<GuitarKind>, wants?: readonly Want[]): void {
  if (typeof OfflineAudioContext === 'undefined') return;
  void kind.then((k) => loadGuitar(decoder(), k, wants)).catch(() => undefined);
}

/**
 * The guitar `kind` and the speaker it plays through, started. The kind comes from the caller (tones.ts and
 * strumPlay.ts read the saved pref), so this file stays free of app state. The speaker and the notes start together,
 * so the first question waits for the slower of them rather than the sum. Rejects with a SoundProblem.
 */
export async function startGuitar(kind: Promise<GuitarKind>, wants?: readonly Want[]): Promise<{ c: AudioContext; guitar: HeldGuitar }> {
  const [c, k] = await Promise.all([openOutput(), kind, kind.then((k) => loadGuitar(decoder(), k, wants))]);
  return { c, guitar: await loadGuitar(c, k, wants) };
}
