import { targetFromName, type ChordTarget } from 'ear-engine';

/**
 * Open chords always in every decider's pool as rivals, beside the drill's own: a strum is judged against
 * them, so a chord outside the drill isn't forced onto the nearest drill chord, and a parallel major or
 * minor is there for the engine's third tie-break (a D with a flat high e against Dm).
 */
export const RIVALS = ['A', 'Am', 'C', 'D', 'Dm', 'E', 'Em', 'F', 'G'];

/** A rival matches any grip of its chord, fifth optional: it only has to say the strum is that chord. */
export function rival(name: string, capo: number): ChordTarget {
  const t = targetFromName(name, { capo, anyVoicing: true });
  // Found from the root, not by its place in pcs, so a spelling that lists tones in another order can't make the third optional.
  const fifth = (t.root + 7) % 12;
  return t.pcs.includes(fifth) ? { ...t, optionalPcs: [fifth] } : t;
}
