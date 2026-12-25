/*
 * The one speaker everything the app's guitar plays goes through (riffs, songs, ear questions, strum patterns).
 * A context made before the mic was used, or before the computer switched outputs, can stay tied to an output nobody
 * hears any more, so the next press replaces it; one that won't start is replaced once before giving up.
 */
import { micUses, SoundProblem, startSpeaker } from './speaker';

let ctx: AudioContext | null = null;
/** The mic uses and output changes `ctx` was made after. */
let madeIn = '';
let outputChanges = 0;
let watching = false;
const era = () => `${micUses()}/${outputChanges}`;

function renew(): AudioContext {
  const old = ctx;
  // Not 'interactive': Safari then takes 128-frame buffers, and an output that wants bigger ones plays nothing.
  ctx = new AudioContext({ latencyHint: 'balanced' });
  madeIn = era();
  if (old && old.state !== 'closed') old.close().catch(() => undefined);
  return ctx;
}

/**
 * The speaker, started and with its clock moving. Call it from the press itself: a new context only starts while the
 * browser counts the player as acting. Rejects with a SoundProblem.
 */
export async function openOutput(): Promise<AudioContext> {
  if (typeof AudioContext === 'undefined') throw new SoundProblem('unsupported');
  if (!watching) {
    watching = true;
    navigator.mediaDevices?.addEventListener?.('devicechange', () => void outputChanges++);
  }
  // Safari before 16.4 can't say whether this is a press: it keeps the context it has until that one fails.
  const pressed = navigator.userActivation?.isActive ?? false;
  const c = !ctx || ctx.state === 'closed' || (pressed && madeIn !== era()) ? renew() : ctx;
  try {
    await startSpeaker(c);
    return c;
  } catch {
    // A second press may have replaced it already; both then wait for the same new one.
    const next = ctx && ctx !== c ? ctx : renew();
    try {
      await startSpeaker(next);
      return next;
    } catch (err) {
      // Started too long after the press to be allowed: the next press begins with a new one.
      if (ctx === next) madeIn = 'stuck';
      throw err;
    }
  }
}

/** How long after it is sent a sound leaves the speaker: a tenth of a second or more over Bluetooth, where the browser says. */
export const speakerLagMs = () => (ctx?.outputLatency || 0) * 1000;
