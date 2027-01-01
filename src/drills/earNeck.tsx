import { midiAt, shape, type IntervalId, type Question, type Spot } from '../ear/notes';
import { noteName } from './earPlan';
import { Neck } from './scaleNeck';

/* Ear training on the neck: the first note, and where the interval from it sits, or a tune as far as it is found. */

export type EarDot = { at: Spot; tone: 'root' | 'next' | 'found' | 'met'; /** It sounds now. */ rings?: boolean; /** Each new number pulses it. */ beat?: number };

const LOOK: Record<EarDot['tone'], string> = {
  root: 'bg-tint text-on-tint',
  next: 'border-2 border-dashed border-tint-text bg-[color-mix(in_oklab,var(--tint)_12%,var(--cell))] text-tint-text',
  found: 'bg-ok text-canvas',
  // As a found note looks in the tab beside it.
  met: 'bg-[color-mix(in_oklab,var(--ok)_18%,var(--cell))] text-ok shadow-[inset_0_0_0_1.5px_var(--ok)]',
};
const SIZE = {
  all: 'size-8 tiny-phone:size-6.5 flat-phone:size-5',
  tab: 'size-[min(--spacing(8),3.5dvh)] sideways:size-6.5 flat-phone:size-5 lg:size-8 short-desk:size-6',
};
const spoken = ({ at }: EarDot) => `${noteName(midiAt(at))}: string ${at.string}, fret ${at.fret}`;

/** Six frets of the neck. Never an open string: the shapes move and open strings don't. */
export function EarNeck({ dots, from, snug = 'all' }: { dots: readonly EarDot[]; from: number; snug?: keyof typeof SIZE }) {
  return (
    <Neck
      lo={Math.max(1, from)}
      snug={snug}
      label={dots.map(spoken).join('. ')}
      dot={(s, f) => {
        const d = dots.find((x) => x.at.string === s + 1 && x.at.fret === f);
        return (
          d && (
            <span className="relative grid place-items-center">
              {d.rings && <span className="b1-ripple absolute inset-0 rounded-full bg-tint/45" aria-hidden />}
              <span key={d.beat} className={`relative grid place-items-center rounded-full text-footnote font-bold ${SIZE[snug]} ${d.beat ? 'fx-replay' : ''} ${LOOK[d.tone]}`}>{noteName(midiAt(d.at))}</span>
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

/**
 * A tune's neck goes with the hand: the note found last stands out, and those found from `since` on stay. Before the first one it shows where to start.
 * `sounding` may only be a note that is found: a dot for any other sound would give the next one away.
 */
export function TuneNeck({ tab, since, at, from, sounding }: { tab: readonly Spot[]; since: number; at: number; from: number; sounding: number | null }) {
  const found = tab.slice(0, Math.max(1, at));
  const last = at ? found.at(-1) : undefined;
  const heard = found.find((x) => midiAt(x) === sounding);
  // A tune comes back to the same notes, and a place on the neck holds one dot.
  const places = new Map([...found.slice(since), ...(heard ? [heard] : [])].map((x) => [midiAt(x), x]));
  const dots = [...places].map(([midi, x]): EarDot => {
    const newest = !!last && midi === midiAt(last);
    return { at: x, tone: !last ? 'root' : newest ? 'found' : 'met', rings: midi === sounding, beat: newest ? at : undefined };
  });
  return <EarNeck dots={dots} from={from} snug="tab" />;
}

/** An interval's shape from C on the 5th string. */
export function ShapeNeck({ id }: { id: IntervalId }) {
  const root: Spot = { string: 5, fret: 3 };
  const next = shape(id, root);
  return <EarNeck dots={[{ at: root, tone: 'root' }, ...(next ? [{ at: next, tone: 'found' as const }] : [])]} from={2} />;
}
