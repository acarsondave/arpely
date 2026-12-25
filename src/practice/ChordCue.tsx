import { Fragment } from 'react';
import { Chord, hasChord } from '../ui/Chord';
import { useFlatPhone } from '../ui/orientation';
import type { Task } from '../store/model';

/** Which chords a task works on, drawn as the shapes the hand will make. A changes pair gets the arrow between. */
export function ChordCue({ names, drill, width }: { names: readonly string[]; drill: Task['drill']; width: number }) {
  const w = useFlatPhone() || names.length > 2 ? Math.round(width * 0.72) : width;
  return (
    <div className={`flex max-w-full items-end justify-center ${width > 120 ? 'gap-10' : names.length > 3 ? 'gap-2' : 'gap-5'}`} role="group" aria-label={`Chords: ${names.join(', ')}`}>
      {names.map((n, i) => (
        <Fragment key={n}>
          {i > 0 && drill === 'changes' && (
            // Level with the middle of the diagrams: the margin is the chord name under them and its gap.
            <span className="mb-8.5 self-center text-title1 leading-none text-label3-graphic flat-phone:mb-7.5" aria-hidden>
              ⇄
            </span>
          )}
          {/* The width is a wish: four chords are wider than a small phone, so they narrow together. */}
          <div className="flex min-w-0 flex-col items-center gap-1.5 flat-phone:gap-0.5" style={{ width: w }}>
            {hasChord(n) && <Chord name={n} fit />}
            <span className="text-title2 font-bold">{n}</span>
          </div>
        </Fragment>
      ))}
    </div>
  );
}
