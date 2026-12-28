/*
 * What is left of a sound the app cut short. A Bluetooth speaker plays what it was sent up to a few tenths of a second
 * late, so a line the coach is stopped in is still in the room when the drill it made way for starts to listen. The mic
 * is deaf until it is gone.
 */

/** Browsers don't all say how late the speaker is, so it is taken to be at least this late: about the worst over Bluetooth. */
const LATE_SEC = 0.4;
/** The fade, and the room after it. */
const DIES_SEC = 0.1;

/** How far ahead of its beat a first note may come. */
const EARLY_SEC = 0.08;

/** When it is gone, on the page's clock. */
let gone = -Infinity;

/** Call as a sound that may be playing is stopped. `lateSec` is how late the browser says the speaker is. */
export function cutShort(lateSec = 0) {
  gone = Math.max(gone, performance.now() + (Math.max(LATE_SEC, lateSec) + DIES_SEC) * 1000);
}

/**
 * Call as a sound that ends by itself just before the mic listens is booked: `inSec` is when it ends. The mic listens again
 * just before `bySec`, gone or not: the player's first note comes then. Both are as sent to a speaker `lateSec` late.
 */
export function diesOut(inSec: number, bySec: number, lateSec = 0) {
  gone = Math.max(gone, performance.now() + Math.min(inSec + Math.max(LATE_SEC, lateSec), bySec + lateSec - EARLY_SEC) * 1000);
}

/** Whether sound taken in at `at` may hold some of it: `at` and `now` on the mic's clock, since a busy page gets the sound late. */
export const inTail = (at: number, now: number) => at < now + (gone - performance.now()) / 1000;
