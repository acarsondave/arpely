import { askOf, namesAt, placeOf, spoken, type Question } from '../drills/circleQuiz';
import { Wheel } from '../drills/Wheel';
import { X } from '../ui/icons';

/** The question on screen and what happened to it: open, answered right, answered wrong, or left too long. */
export type Asked = { q: Question; status: 'ask' | 'right' | 'wrong' | 'slow'; picked?: string };

/** The circle with its question in the middle. Answered, the answer takes the question's place and shows in its own. */
export function AskedWheel({ size, q, status, picked, beat }: { size: number; beat: number } & Asked) {
  const open = status === 'ask';
  const at = placeOf(q.answer);
  // The other name of a black-key answer, said with it: one note, two names.
  const also = q.from === q.to || at < 0 ? undefined : namesAt(at).find((n) => n !== q.answer);
  // Two naturals with nothing between them light up side by side; that is the whole answer.
  const [named = '', , far] = q.note.split(' ');
  const shown = { [q.from]: named, ...(!open && { ...(far && { [q.to]: far }), ...(at >= 0 && { [at]: q.answer }) }) };
  // Two notes and an "and" are three times as wide as one, and a small wheel has little room between its places.
  const [lead, type] = size >= 312 ? ['text-title2', 'text-display-m'] : size < 260 ? ['text-callout', far && open ? 'text-title2' : 'text-title1'] : ['text-body', far && open ? 'text-title1' : 'text-display-s'];
  // "Semitone above" only fits between a small wheel's places in small type.
  const said = open ? q.lead : far ? q.note : askOf(q);
  const line = size < 260 && said.length > 12 ? 'text-caption tracking-tight' : lead;
  return (
    <Wheel size={size} shown={shown} arc={open || q.from === q.to ? undefined : { from: q.from, to: q.to, dir: q.dir }} label={spoken(open ? `Note circle. Only ${shown[q.from]} is named.` : `Note circle. ${askOf(q)}: ${q.answer}.`)}>
      <h2 key={`q${beat}`} className="grid justify-items-center font-bold">
        <span className={`${line} font-semibold text-label2`}>{said}</span>
        <span className={`${type} leading-tight tracking-tight whitespace-nowrap ${status === 'right' ? 'text-ok' : open ? '' : 'text-tint-text'}`}>
          {open ? q.note : q.answer}
          {!open && also && <span className={`${lead} ml-2 text-label2`}>{also}</span>}
        </span>
      </h2>
      {/* The line is kept while the question is open, so the middle never jumps. */}
      <span aria-hidden className={`flex ${size < 200 ? 'h-4' : 'h-6'} items-center gap-1 font-semibold text-label2 ${size >= 312 ? 'text-title3' : 'text-callout'} ${status === 'wrong' ? 'fx-shake' : 'invisible'}`}>
        <X size={16} weight="bold" className="text-bad" />
        <s>{picked}</s>
      </span>
    </Wheel>
  );
}
