/*
 * The hand that plays a score on a context's clock: which string each note is on, what stops it, and how it bends. The live
 * player (liveScore.ts) runs it a little ahead of the speaker; a file (fileScore.ts) runs it ahead of an offline render.
 */
import type { Held, HeldGuitar } from './guitar';
import type { Hit, Score, Span } from './player';

/** A note sent to the clock: the string it's on, when it was due, starts and is let go, and when its last slide or bend arrives. */
type Sent = { id: number; h: Hit; v: Held; due: number; when: number; end: number; moved: number };
/** A stretch of steady playing, from `at` on the clock and `pos` in the score. A loop's return starts a new one. */
type Run = { at: number; pos: number; speed: number };

/** Longer than the second a browser may leave a hidden tab's timers asleep. */
const AHEAD_SEC = 1.3;
/** Time to line the first notes up before they're due. */
export const LEAD_SEC = 0.06;
/** Loud enough for one note on a laptop's speaker; the limiter holds down a strum with a tab over it, which would clip. */
const LEVEL = 1.2;
const LIMITER = { threshold: -6, knee: 0, ratio: 20, attack: 0.002, release: 0.15 };
/** A string struck again, a note let go, and playback stopped. */
const RESTRIKE_SEC = 0.04;
export const STOP_SEC = 0.08;
/** The last notes ring on past the end for this long. */
export const TAIL_SEC = 1.6;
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

/** The guitar's way out of `c`: its level, and the limiter after it. */
export function guitarOut(c: BaseAudioContext) {
  const out = new GainNode(c, { gain: LEVEL });
  const limiter = new DynamicsCompressorNode(c, LIMITER);
  out.connect(limiter).connect(c.destination);
  return { out, close: () => (out.disconnect(), limiter.disconnect()) };
}

export function createHand(c: BaseAudioContext, guitar: HeldGuitar, out: AudioNode, score: Score, start: Run, loop: Span | null) {
  let runs = [start];
  let next = firstFrom(score, start.pos);
  let span = loop;
  /** Every note that may still sound, and the newest on each string of each part. */
  let voices: Sent[] = [];
  const strings = new Map<number, Sent>();

  const run = () => runs[runs.length - 1] as Run;
  const clockOf = (t: number) => run().at + (t - run().pos) / run().speed;
  const posAt = (now: number) => {
    const r = runs.findLast((r) => r.at <= now) ?? runs[0];
    return r ? r.pos + Math.max(0, now - r.at) * r.speed : start.pos;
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

  return {
    fill,
    pickUp,
    restart,
    posAt,
    speed: () => run().speed,
    span: () => span,
    setSpan: (to: Span | null) => void (span = to),
    /** Drops the stretches played before `now`. */
    forget: (now: number) => {
      while (runs[1] && runs[1].at <= now) runs.shift();
    },
    /** Lets everything go at `at`, and takes back what was due after it. */
    end(at: number, fade: number) {
      for (const x of voices) {
        if (x.due > at) x.v.cancel();
        else letGo(x, at, fade);
      }
    },
    /** Every note is sent. */
    done: () => next >= score.hits.length,
  };
}

/** The first hit at or after `pos`; a hair before still counts, since positions come back from the clock. */
function firstFrom({ hits }: Score, pos: number) {
  const i = hits.findIndex((h) => h.t >= pos - 1e-6);
  return i < 0 ? hits.length : i;
}
