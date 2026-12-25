import type { SuspectString } from 'ear-engine';

/** A strum heard as a candidate with a string out of place: which strings, and whether each only adds a tone of the chord. */
export type Near = { chord: string; suspects: SuspectString[]; toneOnly: boolean };

/**
 * One extra open string sounding a tone of the chord. One only: two ringing open strings can spell
 * another chord (an Fmaj7 grip reads as Am plus open strings). A fretted one has its note in `altMidi`.
 */
export function tonesOnly(pcs: readonly number[], suspects: readonly SuspectString[]): boolean {
  return suspects.length === 1 && suspects.every((x) => x.kind === 'extra' && pcs.includes((x.altMidi ?? x.midi) % 12));
}

/** The strings a close strum had out of place on `chord` (`at` 0 low E to 5 high e), lowest first: 'almost' while it doesn't count, 'counted' once a ringing string is let through. */
export type StringTip = { kind: 'almost' | 'counted'; fix: 'mute' | 'check'; strings: string[]; at: number[]; chord: string };

const STRING_NAMES = ['low E', 'A', 'D', 'G', 'B', 'high E'];

/** What to fix on a close strum: mute every ringing extra string, or check the one fretted string likeliest to be off. */
export function tipFor(near: Omit<Near, 'toneOnly'>, kind: 'almost' | 'counted'): StringTip | undefined {
  const [first] = near.suspects;
  if (!first) return undefined;
  const mute = first.kind === 'extra';
  const extra = near.suspects.filter((s) => s.kind === 'extra').map((s) => s.string);
  const at = (mute ? [...new Set(extra)].sort((a, b) => a - b) : [first.string]).filter((s) => STRING_NAMES[s]);
  return at.length ? { kind, fix: mute ? 'mute' : 'check', strings: at.map((s) => STRING_NAMES[s] ?? ''), at, chord: near.chord } : undefined;
}
