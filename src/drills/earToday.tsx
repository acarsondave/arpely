import type { ReactNode } from 'react';
import { TUNES } from '../ear/notes';
import { STEPS, standing, today, type EarLog, type Part } from '../ear/path';
import { EarNeck, ShapeNeck } from './earNeck';
import { CountNames, IntervalBars, VoiceDisc } from './earPicture';
import { EAR_SECONDS, intervalsOf, partName } from './earPlan';

/** What ear training does today, and where that is on the path. The lesson on a root is no more than the way in, so the part after it leads. */
export function earToday(log: EarLog, now: number, seconds = EAR_SECONDS): { part: Part; step: number; parts: Part[] } {
  const parts = today(log, now, seconds);
  const part = parts[0] ?? { kind: 'note', level: 0, seconds, why: '' };
  return { part, step: Math.min(standing(log, now).step, STEPS.length - 1), parts };
}

/** One line for a part, under its picture. */
export const earCaption = (part: Part) => (part.recall ? `${partName(part)}, from memory` : part.kind === 'tune' ? `Find ${partName(part)} by ear` : part.why);

/** A part drawn: the shape to sing and find, the notes to tell apart, or the first note of a tune. */
export function EarPartPicture({ part, step }: { part: Part; step: number }): ReactNode {
  switch (part.kind) {
    case 'about':
      return <CountNames />;
    case 'note':
      return <VoiceDisc is="you" />;
    case 'learn':
      return <ShapeNeck id={part.on ?? 'P5'} />;
    case 'tune': {
      const start = (TUNES.find((t) => t.id === part.tune) ?? TUNES[0])?.starts[part.place ?? 0];
      return start && <EarNeck dots={[{ at: start, tone: 'root' }]} from={start.fret - (part.place ? 4 : 1)} />;
    }
    default:
      return <IntervalBars of={intervalsOf(part, step)} />;
  }
}
