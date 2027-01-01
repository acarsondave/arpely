/* What ear training calls its steps, and the parts of a day's practice, on every screen that names them. */
import { INTERVALS, ORDER, TUNES, noteName as sharpName, type IntervalId } from '../ear/notes';
import type { EarRun, Part } from '../ear/path';

/** The steps of src/ear/path.ts, in its order. */
export const STEP_NAMES = ['Root and fifth', 'Find your note', 'Sing the 5th', 'Sing the 4th', '5th or 4th', 'Sing the octave', 'All three', 'Practice test'] as const;

/** A free session from Any drill, seconds: about eight questions. */
export const EAR_SECONDS = 300;

export const noteName = (midi: number) => sharpName(midi).replace('#', '♯');
export const minutes = (sec: number) => (sec < 60 ? `${Math.round(sec)} s` : `${Math.round(sec / 60)} min`);

type Named = { kind: EarRun['kind']; on?: IntervalId; tune?: string };
const tuneOf = (id: string | undefined) => TUNES.find((t) => t.id === id);

export function partName({ kind, on, tune }: Named): string {
  switch (kind) {
    case 'about':
      return STEP_NAMES[0];
    case 'note':
      return STEP_NAMES[1];
    case 'learn':
      return `Sing the ${INTERVALS[on ?? 'P5'].short}`;
    case 'tell':
      return on === 'P8' ? STEP_NAMES[6] : STEP_NAMES[4];
    case 'test':
      return STEP_NAMES[7];
    case 'tune':
      return tuneOf(tune)?.name ?? 'Find a tune';
    case 'go':
      return 'Another step';
  }
}

/** A part before it is done: which tune to find is picked once it runs. */
export const partTitle = (part: Part) => partName(part.kind === 'tune' && !part.recall ? { kind: 'tune' } : part);

const LEARN_LINE: Record<IntervalId, string> = { P5: 'ear_fifth', P4: 'ear_fourth', P8: 'ear_octave' };

/** The coach's line that opens a part (scripts/coach/lines.json). */
export function partLine({ kind, on, recall }: Pick<Part, 'kind' | 'on' | 'recall'>): string {
  // The tune line sends him looking for a new one.
  if (recall) return 'intro_ear';
  if (kind === 'learn') return LEARN_LINE[on ?? 'P5'];
  if (kind === 'tell') return on === 'P8' ? 'ear_three' : 'ear_tell';
  return `ear_${kind}`;
}

/** How a finished part went, for its row on the result. */
export function partResult(r: EarRun): string {
  if (r.kind === 'about') return 'Seen';
  if (r.kind === 'note') return r.quiet ? 'Skipped' : 'Found';
  if (r.kind !== 'tune') return `${r.right ?? 0} of ${r.asked ?? 0}`;
  if (r.quiet) return 'You found it';
  return r.right === r.asked ? 'Found' : `${r.right ?? 0} of ${r.asked ?? 0} notes`;
}

/** What a part's score is out of. Each kind of question has its own, so a new step is never compared with an easier one. */
const UNIT: Record<IntervalId, { learn: string; tell: string }> = {
  P5: { learn: '% 5ths', tell: '% 5th or 4th' },
  P4: { learn: '% 4ths', tell: '% 5th or 4th' },
  P8: { learn: '% octaves', tell: '% all three' },
};

/** A session's score: the share right in its latest questions. A tune has none, and neither has a part too short to say anything. */
export function earScore(runs: readonly EarRun[]): { value: number; unit: string } | undefined {
  const r = runs.findLast((x) => (x.kind === 'learn' || x.kind === 'tell' || x.kind === 'test') && (x.asked ?? 0) > 0);
  if (!r?.asked) return undefined;
  const unit = r.kind === 'test' ? '% test' : UNIT[r.on ?? 'P5'][r.kind === 'tell' ? 'tell' : 'learn'];
  return { value: Math.round(((r.right ?? 0) / r.asked) * 100), unit };
}

/** Whether a part is answered through the microphone; telling intervals apart is answered by tap. */
export const needsMic = (kind: Part['kind']) => kind === 'note' || kind === 'learn' || kind === 'tune';

/** The intervals a part is about, for its picture: the one in hand, and those met before it. */
export function intervalsOf(part: Pick<Part, 'kind' | 'on'>, step: number): { id: IntervalId; state: 'now' | 'met' | 'ahead' }[] {
  const met = step >= 5 ? 3 : step >= 3 ? 2 : step >= 2 ? 1 : 0;
  return ORDER.map((id, i) => ({ id, state: part.kind === 'test' || (part.kind === 'tell' && i < met) || id === (part.on ?? (part.kind === 'about' ? 'P5' : undefined)) ? 'now' : i < met ? 'met' : 'ahead' }));
}
