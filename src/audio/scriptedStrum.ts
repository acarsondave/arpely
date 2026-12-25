import type { Heard } from './chordHearer';

/** A scripted strum: a chord name (`G?` for a partial one), null, or `~G:4` for a strike close to G with string 4 fretted wrong (`~G:4+` an extra open string). */
export function scriptedStrum(at: number, chord: string | null): Heard {
  if (!chord?.startsWith('~')) {
    const partial = chord?.endsWith('?');
    return { at, chord: partial ? (chord?.slice(0, -1) ?? null) : chord, source: 'strike', grade: partial ? 'partial' : 'clean' };
  }
  const m = chord.match(/^~(\w+):([0-5]+)(\+?)$/);
  if (!m) throw new Error(`Scripted strum "${chord}": expected ~<chord>:<strings 0-5>[+]`);
  const tone = m[3] === '+';
  return { at, chord: null, source: 'strike', near: { chord: m[1] ?? '', toneOnly: tone && m[2]?.length === 1, suspects: [...(m[2] ?? '')].map((s) => ({ string: Number(s), midi: 0, kind: tone ? 'extra' : 'wrong-note', confidence: 1 })) } };
}
