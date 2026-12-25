import { gradeStrum, type StrumVerdict } from 'ear-engine';
import type { Heard } from './chordHearer';

/** What a strum says about the chord it was accepted as. */
export function accepted(chord: string, v: StrumVerdict): Partial<Heard> {
  const grade = gradeStrum(v) === 'partial' ? 'partial' : 'clean';
  const open = v.ringing?.length ? v.ringing : null;
  return {
    grade,
    rang: v.strings.filter((x) => x.status === 'ok').length,
    ...(v.detuned?.length ? { detuned: v.detuned } : {}),
    ...(open ? { ringing: { chord, suspects: [...open].sort((a, b) => a.string - b.string) } } : {}),
    ...(open && grade === 'partial' && gradeStrum({ ...v, ringing: undefined }) === 'clean' ? { onlyRinging: true } : {}),
  };
}
