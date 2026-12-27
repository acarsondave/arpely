/* A score through a running AudioContext: notes go to its clock a little ahead, so tempo, loop and place change at once. */
import type { HeldGuitar } from './guitar';
import { createHand, guitarOut, LEAD_SEC } from './hand';
import type { Score, Span, Sounding } from './player';

export function liveScore(c: AudioContext, guitar: HeldGuitar, score: Score, from: number, speed: number, loop: Span | null): Sounding {
  const { out, close } = guitarOut(c);
  const hand = createHand(c, guitar, out, score, { at: c.currentTime + LEAD_SEC, pos: from, speed }, loop);
  /** What is heard left the clock `outputLatency` ago, which a Bluetooth speaker makes long enough to see. */
  const heardAt = () => c.currentTime - (c.outputLatency || 0);
  hand.pickUp(from);
  hand.fill();
  return {
    clock: () => c.currentTime,
    // Another sound replaced this speaker (output.ts).
    lost: () => c.state === 'closed',
    pos: () => hand.posAt(heardAt()),
    tick() {
      hand.fill();
      hand.forget(heardAt());
    },
    setSpeed: (speed) => void (speed !== hand.speed() && hand.restart(hand.posAt(c.currentTime), speed, false)),
    setLoop(to) {
      const span = hand.span();
      if (to?.from === span?.from && to?.to === span?.to) return;
      hand.setSpan(to);
      hand.restart(hand.posAt(c.currentTime), hand.speed(), false);
    },
    seek: (to) => hand.restart(to, hand.speed(), true),
    finish: (fade) => hand.end(c.currentTime, fade),
    mute: () => out.disconnect(),
    close,
  };
}
