/*
 * Plays a score on the guitar in hand: a riff, a tab, or a song's chords and tab together. Notes are handed to the
 * audio clock a little ahead, so they keep time whatever the page is doing, and the screen reads its position off
 * that same clock. It stops when the mic turns on: the app must never hear its own guitar as the player's.
 */
import { guitarKind } from '../app/guitar';
import { startGuitar, warmGuitar, type Held, type Want } from './guitar';
import { claimSpeaker, freeSpeaker, micIsOn, onMic, SoundProblem } from './speaker';

/** One string sounded. Times (`t`, `until`) are in the score's own unit; `play`'s speed says how many pass in a second. */
export type Hit = {
  t: number;
  /** Seconds after `t`, for a strum's roll across the strings. */
  lag?: number;
  /** String in tab order, 0 = high e. A new hit on a string stops the one before it, within a part. */
  s: number;
  /** Which guitar: a song's chords and its tab ring apart. */
  part?: number;
  midi: number;
  gain: number;
  hard?: boolean;
  slurred?: boolean;
  /** A string slapped dead: a short, dull knock. */
  dead?: boolean;
  /** When the hand lets it go; absent, it rings until its string is struck again. */
  until?: number;
  /** Slides and bends: the pitch reaches `semis` from the plucked note at `t`, moving for at most `over`. */
  glides?: { t: number; semis: number; over: number }[];
  /** Vibrato from here to the note's end. */
  waver?: number;
};
export type Score = { /** In time order. */ hits: readonly Hit[]; length: number };

type Span = { from: number; to: number };
/** A note sent to the clock: the string it's on, when it was due, starts and is let go, and when its last slide or bend arrives. */
type Sent = { id: number; h: Hit; v: Held; due: number; when: number; end: number; moved: number };
export type Playing = {
  /** Where the sound is now, in the score's unit. */
  pos: () => number;
  setSpeed: (speed: number) => void;
  setLoop: (loop: Span | null) => void;
  seek: (to: number) => void;
  stop: () => void;
};

/** Longer than the second a browser may leave a hidden tab's timers asleep. */
const AHEAD_SEC = 1.3;
const TICK_MS = 100;
/** Time to line the first notes up before they're due. */
const LEAD_SEC = 0.06;
/** Loud enough for one note on a laptop's speaker; the limiter holds down a strum with a tab over it, which would clip. */
const LEVEL = 1.2;
const LIMITER = { threshold: -6, knee: 0, ratio: 20, attack: 0.002, release: 0.15 };
/** A string struck again, a note let go, and playback stopped. */
const RESTRIKE_SEC = 0.04;
const STOP_SEC = 0.08;
/** The last notes ring on past the end for this long. */
const TAIL_SEC = 1.6;
const DEAD_SEC = 0.045;
const DEAD_HZ = 700;
/** Longest a slide or bend takes to arrive. */
const GLIDE_SEC = 0.14;
const WAVER_AFTER_SEC = 0.18;
const WAVER_SEMIS = 0.35;
/** No two strokes of a hand land quite alike. */
const JITTER_SEC = 0.004;
const VELOCITY_SPREAD = 0.12;
/** A note missed by more than this, on a page that froze, is left out: played late, all the missed ones would sound at once. */
const LATE_SEC = 0.1;
/** Starting inside a chord with nothing to strike for this long, the hand strikes it again: the silence would read as a failed press. */
const PICK_UP_SEC = 0.3;
/** The clock standing still this long means nothing is heard. */
const STUCK_MS = 1500;

const wants = (score: Score): Want[] => score.hits.map(({ midi, s, hard }) => ({ midi, s, hard }));

/** Loads what `score` needs before the press. */
export const warmScore = (score: Score) => warmGuitar(guitarKind.ready(), wants(score));

type Options = {
  /** Score units a second. */
  speed: number;
  from?: number;
  loop?: Span | null;
  /** Playback ended without `stop`: at the end, for the mic or another score, or with the SoundProblem that stopped it. */
  onEnd: (problem?: SoundProblem) => void;
};

/** The one score playing, and how a new one ends it. */
let current: { playing: Playing; replace: () => void } | null = null;
let presses = 0;

/**
 * Starts `score`. Call it from the press. Null when that press no longer counts once the guitar has loaded: another
 * came after it, or the page was put away. Rejects with a SoundProblem when nothing would be heard.
 */
export async function playScore(score: Score, { speed, from = 0, loop = null, onEnd }: Options): Promise<Playing | null> {
  if (micIsOn()) throw new SoundProblem('mic');
  const press = ++presses;
  const seen = !document.hidden;
  const { c, guitar } = await startGuitar(guitarKind.ready(), wants(score));
  if (press !== presses) return null;
  if (micIsOn()) throw new SoundProblem('mic');
  if (seen && document.hidden) {
    if (!current) freeSpeaker();
    return null;
  }
  current?.replace();
  // A score that ended while this one loaded has let the speaker go.
  claimSpeaker();

  const out = new GainNode(c, { gain: LEVEL });
  const limiter = new DynamicsCompressorNode(c, LIMITER);
  out.connect(limiter).connect(c.destination);
  /** Stretches of steady playing, each from `at` on the clock and `pos` in the score. A loop's return starts a new one. */
  let runs = [{ at: c.currentTime + LEAD_SEC, pos: from, speed }];
  let next = firstFrom(score, from);
  let span = loop;
  /** Every note that may still sound, and the newest on each string of each part. */
  let voices: Sent[] = [];
  const strings = new Map<number, Sent>();
  let over = false;

  /** What is heard left the clock `outputLatency` ago, which a Bluetooth speaker makes long enough to see. */
  const heardAt = () => c.currentTime - (c.outputLatency || 0);
  const run = () => runs[runs.length - 1] as (typeof runs)[number];
  const clockOf = (t: number) => run().at + (t - run().pos) / run().speed;
  const at = (now: number) => {
    const r = runs.findLast((r) => r.at <= now) ?? runs[0];
    return r ? r.pos + Math.max(0, now - r.at) * r.speed : from;
  };

  function sound(h: Hit) {
    const due = clockOf(h.t);
    const when = Math.max(c.currentTime, due + (h.lag ?? 0) + Math.random() * JITTER_SEC);
    const id = (h.part ?? 0) * 6 + h.s;
    const v = guitar.pluck(out, h.midi, when, h.gain * (1 - Math.random() * VELOCITY_SPREAD), {
      s: h.s,
      hard: h.hard,
      slurred: h.slurred,
      dull: h.dead ? DEAD_HZ : undefined,
    });
    const x: Sent = { id, h, v, due, when, end: Infinity, moved: when };
    hold(x);
    move(x, when);
    voices.push(x);
  }

  function letGo(x: Sent | undefined, at: number, fade: number) {
    if (!x || at >= x.end) return;
    x.end = at;
    x.v.release(at, fade);
  }

  /** Puts the note on its string, stopping the one before it, and says when the hand lets it go. */
  function hold(x: Sent) {
    const { h, when } = x;
    letGo(strings.get(x.id), when, RESTRIKE_SEC);
    strings.set(x.id, x);
    if (h.dead) letGo(x, when + DEAD_SEC, RESTRIKE_SEC);
    else if (h.until !== undefined) letGo(x, Math.max(when + DEAD_SEC, clockOf(h.until)), STOP_SEC);
  }

  /** The note's slides, bends and vibrato still to come after `free`. */
  function move(x: Sent, free: number) {
    const { h, v } = x;
    for (const g of h.glides ?? []) {
      const arrive = clockOf(g.t);
      const start = Math.max(free, arrive - Math.min(GLIDE_SEC, g.over / run().speed));
      if (arrive <= start) continue;
      v.glide(start, g.semis, arrive - start);
      x.moved = free = arrive;
    }
    if (h.waver === undefined) return;
    const start = Math.max(free, clockOf(h.waver) + WAVER_AFTER_SEC);
    const stop = Math.min(x.end, x.when + 4);
    if (stop - start > 0.1) v.waver(start, stop - start, WAVER_SEMIS);
  }

  /** Strikes the chord `pos` falls inside when nothing else is due soon. */
  function pickUp(pos: number) {
    const inside = score.hits[next - 1]?.t;
    if (inside === undefined || clockOf(score.hits[next]?.t ?? score.length) - run().at < PICK_UP_SEC) return;
    for (const h of score.hits) if (h.t === inside && !h.dead && (h.until ?? Infinity) > pos) sound({ ...h, t: pos, glides: undefined, waver: undefined });
  }

  function fill() {
    const horizon = c.currentTime + AHEAD_SEC;
    for (;;) {
      const h = score.hits[next];
      const wrap = span && run().pos < span.to ? span : null;
      if (wrap && (!h || h.t >= wrap.to)) {
        const back = clockOf(wrap.to);
        if (back > horizon) break;
        // What rings at the loop's end belongs there, not under the first chord.
        for (const x of strings.values()) letGo(x, back, STOP_SEC);
        runs.push({ at: back, pos: wrap.from, speed: run().speed });
        next = firstFrom(score, wrap.from);
        continue;
      }
      if (!h || clockOf(h.t) > horizon) break;
      if (clockOf(h.t) > c.currentTime - LATE_SEC) sound(h);
      next++;
    }
    voices = voices.filter((x) => x.end + STOP_SEC > c.currentTime);
    while (runs[1] && runs[1].at <= heardAt()) runs.shift();
  }

  /** Takes back what hasn't been heard and carries on from `pos`, cutting what rings or timing the rest of it anew. */
  function restart(pos: number, speed: number, cut: boolean) {
    const now = c.currentTime;
    for (const x of voices) if (x.due > now) x.v.cancel();
    voices = voices.filter((x) => x.due <= now);
    strings.clear();
    runs = cut ? [{ at: now + LEAD_SEC, pos, speed }] : [...runs.filter((r) => r.at < now), { at: now, pos, speed }];
    next = firstFrom(score, pos);
    for (const x of voices) {
      if (cut) letGo(x, now, STOP_SEC);
      else if (x.end > now) {
        x.v.hold();
        x.end = Infinity;
        hold(x);
        if (x.moved <= now) continue;
        x.v.settle(x.h.glides?.findLast((g) => g.t <= pos)?.semis ?? 0);
        move(x, now);
      }
    }
    if (cut) pickUp(pos);
    fill();
  }

  function finish(fade: number) {
    over = true;
    if (current?.playing === playing) current = null;
    clearInterval(timer);
    unmic();
    document.removeEventListener('visibilitychange', onHidden);
    const now = c.currentTime;
    for (const x of voices) {
      if (x.due > now) x.v.cancel();
      else letGo(x, now, fade);
    }
    // The last notes are still the app's own.
    const unmicTail = onMic(() => out.disconnect());
    setTimeout(() => {
      unmicTail();
      out.disconnect();
      limiter.disconnect();
      if (!current) freeSpeaker();
    }, fade * 1000 + 100);
  }
  const end = (fade: number, problem?: SoundProblem) => {
    if (over) return;
    finish(fade);
    onEnd(problem);
  };

  let ticked = { clock: c.currentTime, wall: performance.now() };
  const timer = setInterval(() => {
    // Another sound replaced this speaker (output.ts).
    if (c.state === 'closed') return end(STOP_SEC);
    const wall = performance.now();
    if (c.currentTime > ticked.clock) ticked = { clock: c.currentTime, wall };
    // A timer that slept says nothing about the clock: it's judged only against ticks that came on time.
    else if (wall - ticked.wall > STUCK_MS) return end(STOP_SEC, new SoundProblem('stuck'));
    fill();
    if (playing.pos() >= score.length) end(TAIL_SEC);
  }, TICK_MS);
  const unmic = onMic(() => end(STOP_SEC));
  // A phone cuts the sound of a page put away, and a hidden tab's timers sleep, so it stops there with its place kept.
  const onHidden = () => document.hidden && end(STOP_SEC);
  document.addEventListener('visibilitychange', onHidden);

  const playing: Playing = {
    pos: () => Math.min(score.length, at(heardAt())),
    setSpeed: (speed) => void (!over && speed !== run().speed && restart(at(c.currentTime), speed, false)),
    setLoop(to) {
      if (over || (to?.from === span?.from && to?.to === span?.to)) return;
      span = to;
      restart(at(c.currentTime), run().speed, false);
    },
    seek: (to) => void (!over && restart(to, run().speed, true)),
    stop: () => void (!over && finish(STOP_SEC)),
  };
  current = { playing, replace: () => end(STOP_SEC) };
  pickUp(from);
  fill();
  return playing;
}

/** The first hit at or after `pos`; a hair before still counts, since positions come back from the clock. */
function firstFrom({ hits }: Score, pos: number) {
  const i = hits.findIndex((h) => h.t >= pos - 1e-6);
  return i < 0 ? hits.length : i;
}
