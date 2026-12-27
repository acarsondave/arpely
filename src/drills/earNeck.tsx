import { midiAt, shape, type IntervalId, type Question, type Spot } from '../ear/notes';
import { noteName } from './earPlan';
import { Neck } from './scaleNeck';

/* Ear training on the neck: the first note, and where the interval from it sits. */

export type EarDot = { at: Spot; tone: 'root' | 'next' | 'found'; /** It sounds now. */ rings?: boolean };

const LOOK: Record<EarDot['tone'], string> = {
  root: 'bg-tint text-on-tint',
  next: 'border-2 border-dashed border-tint-text bg-[color-mix(in_oklab,var(--tint)_12%,var(--cell))] text-tint-text',
  found: 'bg-ok text-canvas',
};
const spoken = ({ at }: EarDot) => `${noteName(midiAt(at))}: string ${at.string}, fret ${at.fret}`;

/** Six frets of the neck. Never an open string: the shapes move and open strings don't. */
export function EarNeck({ dots, from }: { dots: readonly EarDot[]; from: number }) {
  return (
    <Neck
      lo={Math.max(1, from)}
      snug="phone"
      label={dots.map(spoken).join('. ')}
      dot={(s, f) => {
        const d = dots.find((x) => x.at.string === s + 1 && x.at.fret === f);
        return (
          d && (
            <span className="relative grid place-items-center">
              {d.rings && <span className="b1-ripple absolute inset-0 rounded-full bg-tint/45" aria-hidden />}
              <span className={`relative grid size-8 place-items-center rounded-full text-footnote font-bold tiny-phone:size-6.5 flat-phone:size-5 ${LOOK[d.tone]}`}>{noteName(midiAt(d.at))}</span>
            </span>
          )
        );
      }}
    />
  );
}

/** A question's neck: its first note, and the second once it may be seen. `sounding` is the note ringing now. */
export function QuestionNeck({ question: q, next, sounding }: { question: Question; next: 'hidden' | 'shown' | 'found'; sounding: number | null }) {
  const dots: EarDot[] = [{ at: q.root, tone: 'root', rings: sounding === q.rootMidi }];
  if (next !== 'hidden') dots.push({ at: q.next, tone: next === 'found' ? 'found' : 'next', rings: sounding === q.nextMidi });
  return <EarNeck dots={dots} from={Math.min(q.root.fret, q.next.fret) - 1} />;
}

/** An interval's shape from C on the 5th string. */
export function ShapeNeck({ id }: { id: IntervalId }) {
  const root: Spot = { string: 5, fret: 3 };
  const next = shape(id, root);
  return <EarNeck dots={[{ at: root, tone: 'root' }, ...(next ? [{ at: next, tone: 'found' as const }] : [])]} from={2} />;
}
