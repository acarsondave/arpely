/* Tells a microphone that hears nothing at all (a closed laptop's, an empty jack's) from one in a quiet room. */
import { idOf } from './openMic';

/** How long a mic may give nothing but exact zeros. A working one adds noise of its own, even in a silent room. */
const SILENT_S = 2;

/** Blocks from the mic before this one can still arrive for a moment, and say nothing about it. */
const HANDOVER_S = 0.25;

/** 'settled' at the first sound, or once the track carries another microphone; 'silent' after SILENT_S of zeros. */
export type SilenceCheck = (block: Float32Array, at: number) => 'settled' | 'silent' | undefined;

/** Judges the microphone behind `track`, connected at context time `from`, by its blocks. Zeros while it is muted for a call, or ended, don't count. */
export function silenceCheck(track: MediaStreamTrack, from: number): SilenceCheck {
  const id = idOf(track);
  let since: number | null = null;
  return (block, at) => {
    if (idOf(track) !== id) return 'settled';
    if (at < from + HANDOVER_S) return undefined;
    if (block.some((sample) => sample !== 0)) return 'settled';
    if (track.muted || track.readyState === 'ended') since = null;
    else since ??= at;
    return since !== null && at - since >= SILENT_S ? 'silent' : undefined;
  };
}
