/*
 * A score as files, for Safari on a Mac (files.ts). A short take starts the sound, and longer ones take over while it
 * plays, as does a new take after a change of tempo or loop. Each new take runs silently beside the old one, is brought
 * onto its place, and then the two swap, so the join isn't heard.
 */
import type { GuitarKind } from '../store/prefTypes';
import { LEAD_SEC, MAX_SEC, openFile, render, sleep, type FileSound } from './files';
import { loadGuitar, type Want } from './guitar';
import { createHand, guitarOut, STOP_SEC, TAIL_SEC } from './hand';
import type { Score, Sounding, Span } from './player';
import { onMic } from './speaker';

/** The take that starts the sound: short, so it is drawn before the wait is felt. */
const FIRST_SEC = 5;
/** A take that joins another begins this long before the join, so what was struck earlier still rings in it. */
const BEFORE_SEC = 4;
/** The takes after the first. A loop's rounds are drawn into them one after another. */
const LONG_SEC = MAX_SEC - BEFORE_SEC - TAIL_SEC;
/** How long the two run side by side before they swap: enough to line them up, short enough for a change of tempo. */
const BESIDE_SEC = 0.6;
const BESIDE_QUICK_SEC = 0.15;
/** The offline render stops this often for the hand to send the next notes (it sends 1.3 s ahead). */
const STEP_SEC = 1;
/** How long a loaded element takes from play() to its first sound, until one has been timed. */
const START_SEC = 0.007;
const ALIGN_MS = 15;
/** Closer than this, two takes sound as one. */
const CLOSE_SEC = 0.004;
const FAR_SEC = 0.03;
const CATCH_UP = 0.25;
/** An element's clock says nothing reliable for this long after a jump or a change of pace. */
const SETTLE_MS = 30;
/** How much longer the old take may sound while the new one is still off its place. */
const PATIENT_SEC = 0.4;
/** Takes swap just before a note, whose attack covers the join, looking back this far for one. */
const COVER_SEC = 3;
const SWAP_SEC = 0.024;

/** A drawn take at `speed`: `join` is where in the file it takes over, `end` where its notes run out, unless it holds the score's `last` note. */
type Take = { sound: FileSound; speed: number; posAt: (t: number) => number; join: number; end: number; last: boolean };

/** Loads the guitar and draws the first take, ready for `start`. */
export async function fileScore(kind: Promise<GuitarKind>, wants: readonly Want[], score: Score, from: number, speed: number, loop: Span | null) {
  const k = await kind;
  // The first load says whether there is a guitar at all; each take then finds its notes decoded.
  await loadGuitar(new OfflineAudioContext(1, 1, 48_000), k, wants);
  let want = { speed, loop };
  /** Seconds drawn in a second, from the last take. */
  let pace = FIRST_SEC / 0.2;
  let startSec = START_SEC;

  async function draw(pos: number, sec: number, joins: boolean): Promise<Take> {
    const { speed, loop } = want;
    const looping = loop && pos < loop.to ? loop : null;
    // Nothing rings into a loop from before it.
    const floor = looping && pos >= looping.from ? looping.from : 0;
    const join = joins ? Math.min(BEFORE_SEC, (pos - floor) / speed) : 0;
    const lead = joins ? 0 : LEAD_SEC;
    const over = lead + join + (score.length - pos) / speed;
    const last = !looping && over <= join + sec;
    const end = last ? over : join + sec;
    const length = last ? over + TAIL_SEC : end;
    const began = performance.now();
    let posAt: Take['posAt'] = () => pos;
    const file = await render(length, async (c) => {
      const hand = createHand(c, await loadGuitar(c, k, wants), guitarOut(c).out, score, { at: lead, pos: pos - join * speed, speed }, looping);
      posAt = hand.posAt;
      const fill = () => {
        hand.fill();
        if (last && hand.done()) hand.end(over, TAIL_SEC);
      };
      if (!joins) hand.pickUp(pos);
      fill();
      for (let t = STEP_SEC; t < length; t += STEP_SEC) void c.suspend(t).then(() => (fill(), c.resume()));
    });
    pace = length / Math.max(0.001, (performance.now() - began) / 1000);
    return { sound: await openFile(file), speed, posAt, join, end, last };
  }

  /** The take that sounds. */
  let on = await draw(from, FIRST_SEC, false);
  /** Bumped by everything that makes a take still being drawn the wrong one. */
  let turn = 0;
  let drawing: Promise<unknown> = Promise.resolve();
  const drop = () => {
    turn++;
    on.sound.stop();
  };

  /** Draws a take for the change `mine`, or nothing once another came after it. One at a time: a drag asks for sixty a second. */
  function drawFor(mine: number, ...take: Parameters<typeof draw>): Promise<Take | null> {
    const drawn = drawing.then(async () => {
      if (mine !== turn) return null;
      const next = await draw(...take);
      if (mine === turn) return next;
      next.sound.stop();
      return null;
    });
    drawing = drawn.catch(() => undefined);
    return drawn;
  }

  return { drop, start };

  async function start(): Promise<Sounding> {
    /** Silences what sounds: the mic can turn on while the first take starts. */
    const unmic = onMic(() => on.sound.stop());
    await on.sound.start().finally(unmic);
    /** Where a jump is going, until it sounds. */
    let going: number | null = null;
    let failed = false;
    /** The next take is on its way: this one running out is a wait, not the end. */
    let coming = 0;

    /**
     * Where the playhead belongs since a change the sounding take doesn't know of: from `pos` at its second `at`, round
     * `loop`. A loop set just before its end so still turns there, though that take runs on past it until the next is here.
     */
    let plan: { at: number; pos: number; loop: Span | null } | null = null;

    const now = () => on.sound.now();
    const placeAt = (t: number) => {
      if (!plan) return on.posAt(t);
      const pos = plan.pos + (t - plan.at) * on.speed;
      const { loop } = plan;
      return loop && plan.pos < loop.to && pos >= loop.to ? loop.from + ((pos - loop.to) % (loop.to - loop.from)) : pos;
    };
    /** How fast the sounding take runs: bent, its pitch kept, from a change of tempo until the take drawn for it is here. */
    const rate = () => want.speed / on.speed;
    const guard = (work: Promise<void>) => {
      const mine = turn;
      coming++;
      void work.catch((err: unknown) => {
        if (mine !== turn) return;
        console.warn('The guitar’s next take did not play.', err);
        failed = true;
      }).finally(() => coming--);
    };

    /** Lets `next` take over when the sounding take reaches `at`. False when it was overtaken. */
    async function handOver(next: Take, at: number, beside: number, mine: number): Promise<boolean> {
      const { sound, join } = next;
      const old = on;
      const lead = Math.min(beside, join);
      const left = () => (old.sound.over() ? 0 : (at - old.sound.now()) / rate());
      sound.el.volume = 0;
      sound.el.currentTime = join - lead;
      while (mine === turn && left() > lead + startSec) await sleep(Math.max(1, Math.min(ALIGN_MS, (left() - lead - startSec) * 1000)));
      // Paused by the Mac: nothing may start by itself after that.
      if (mine !== turn || old.sound.halted()) return sound.stop(), false;
      // A take that is late starts at its join, or where the old one has got to by now.
      const from = join - Math.min(lead, left());
      const asked = performance.now();
      await sound.start(from);
      startSec = (performance.now() - asked) / 1000;
      for (;;) {
        const behind = join - left() - sound.el.currentTime;
        const placed = Math.abs(behind) <= CLOSE_SEC;
        if (mine !== turn || old.sound.over() || left() <= (placed ? 0 : -PATIENT_SEC)) break;
        if (placed) await sleep(Math.max(1, Math.min(ALIGN_MS, left() * 1000)));
        else {
          // Still silent, so far off it can jump. Near, it changes pace once for as long as it takes: every change makes it hitch.
          if (Math.abs(behind) > FAR_SEC) sound.el.currentTime += behind;
          else {
            sound.el.playbackRate = 1 + Math.sign(behind) * CATCH_UP;
            await sleep((Math.abs(behind) / CATCH_UP) * 1000);
            sound.el.playbackRate = 1;
          }
          await sleep(SETTLE_MS);
        }
      }
      if (mine !== turn || old.sound.halted()) return sound.stop(), false;
      sound.el.volume = 1;
      on = next;
      plan = null;
      old.sound.stop(SWAP_SEC);
      return true;
    }

    /** The best moment near the take's end to leave it: just before a note. */
    function leaveAt(): number {
      const at = Math.max(now() + 0.5, on.end - BESIDE_SEC);
      const pos = on.posAt(at);
      const hit = score.hits.findLast((h) => h.t <= pos);
      const back = hit ? (pos - hit.t) / want.speed + 0.01 : Infinity;
      return back < COVER_SEC && at - back > now() + BESIDE_SEC && (!want.loop || (hit?.t ?? 0) > want.loop.from) ? at - back : at;
    }

    /** Draws what comes after the sounding take, as long a one as is sure to be ready. */
    async function extend(mine: number) {
      while (mine === turn && !on.last) {
        const at = leaveAt();
        const sec = Math.max(FIRST_SEC, Math.min(LONG_SEC, ((at - now()) / 2) * pace - BEFORE_SEC));
        const next = await drawFor(mine, on.posAt(at), sec, true);
        if (!next || !(await handOver(next, at, BESIDE_SEC, mine))) return;
      }
    }

    /** Takes up a new tempo or loop from a moment ahead. */
    async function revise() {
      const mine = ++turn;
      let wait = BESIDE_QUICK_SEC + startSec + (1.5 * (FIRST_SEC + BEFORE_SEC)) / pace;
      for (; ; wait *= 2) {
        // No later than the sounding take lasts.
        const at = Math.min(now() + wait * rate(), on.last ? on.end + TAIL_SEC : on.end);
        // Over before it could change. A take that would go round again is stopped at the end.
        if (placeAt(at) >= score.length) {
          const left = () => (on.last || on.sound.over() ? 0 : (score.length - placeAt(now())) / want.speed);
          while (mine === turn && left() > 0) await sleep(Math.max(1, Math.min(ALIGN_MS, left() * 1000)));
          if (mine === turn && !on.last) on.sound.stop(SWAP_SEC);
          return;
        }
        const next = await drawFor(mine, placeAt(at), FIRST_SEC, true);
        if (!next) return;
        if (at - now() < startSec * rate() && wait < 1) {
          next.sound.stop();
          continue;
        }
        if (await handOver(next, at, BESIDE_QUICK_SEC, mine)) await extend(mine);
        return;
      }
    }

    async function jump(to: number) {
      const mine = ++turn;
      going = to;
      plan = null;
      on.sound.stop(STOP_SEC);
      const next = await drawFor(mine, to, FIRST_SEC, false);
      if (!next) return;
      on = next;
      await next.sound.start();
      if (mine !== turn) return;
      going = null;
      await extend(mine);
    }

    /** A change while a jump is still being drawn starts the jump over with it. */
    const change = (to: Partial<typeof want>) => {
      const pos = placeAt(now());
      want = { ...want, ...to };
      if (on.sound.halted()) return;
      // Changed so often that no take could follow: it goes on from here.
      if (going !== null || on.sound.over()) return guard(jump(going ?? pos));
      plan = { at: now(), pos, loop: want.loop };
      on.sound.el.playbackRate = rate();
      guard(revise());
    };
    guard(extend(turn));

    return {
      clock: () => (failed ? 0 : going === null ? now() : performance.now()),
      lost: () => going === null && !failed && (on.sound.halted() || (!coming && on.sound.over())),
      pos: () => going ?? placeAt(now()),
      tick: () => undefined,
      setSpeed(speed) {
        if (speed !== want.speed) change({ speed });
      },
      setLoop(loop) {
        if (loop?.from !== want.loop?.from || loop?.to !== want.loop?.to) change({ loop });
      },
      seek: (to) => guard(jump(to)),
      finish(fade) {
        turn++;
        // At the score's own end, the fade is drawn in the file.
        if (!(on.last && fade === TAIL_SEC)) on.sound.stop(fade);
      },
      mute: () => on.sound.stop(),
      close: drop,
    };
  }
}
