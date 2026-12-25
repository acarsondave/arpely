import { noteName, STRINGS } from '../drills/finderQuiz';
import { fingering } from '../drills/playbackQuiz';
import { Neck } from '../drills/scaleNeck';

/** Show me: the phrase on frets 0-5, numbered in the order it's played; a note it returns to carries every turn. */
export function ShowNeck({ phrase }: { phrase: readonly number[] }) {
  const at = fingering(phrase);
  const label = at.map((d, i) => `${noteName(phrase[i] as number)} ${d.f === 0 ? 'open' : `fret ${d.f}`} on the ${STRINGS[d.s]?.name} string`).join(', ');
  return (
    <Neck
      lo={0}
      snug="phone"
      label={label}
      dot={(s, f) => {
        const turns = at.flatMap((d, i) => (d.s === s && d.f === f ? [i + 1] : []));
        return (
          turns.length > 0 && (
            <span className="fx-pop relative grid h-8 min-w-8 tiny-phone:h-6.5 tiny-phone:min-w-6.5 flat-phone:h-5 flat-phone:min-w-5 place-items-center rounded-full bg-tint px-0.5 text-footnote font-bold text-on-tint" style={{ animationDelay: `calc(var(--dur-stagger) * ${(turns[0] as number) - 1})` }}>
              {turns.join('·')}
            </span>
          )
        );
      }}
    />
  );
}
