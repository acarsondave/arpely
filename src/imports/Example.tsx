import { useState } from 'react';
import { ARROW } from '../songs/parts';
import { shapeOf } from '../ui/Chord';
import { Glyph } from '../ui/ChordGlyph';
import { ArrowClockwise } from '../ui/icons';
import './journey.css';
import { Laptop } from './Laptop';

/* The whole of importing as one picture: a lesson plays on a computer, the helper on that computer takes its chords, and a song comes out. */

const CHORDS = ['G', 'D', 'Em', 'C'] as const;
const STRUM = ['D', '-', 'D', 'U', '-', 'U', 'D', 'U'] as const;
const CHIP = 'rounded-xl bg-(--video-chip) px-3 py-1 text-title3 font-bold text-(--on-video)';
const turn = (i: number) => ({ '--i': i }) as React.CSSProperties;

const Bar = ({ chord, i }: { chord: string; i: number }) => {
  const shape = shapeOf(chord);
  return (
    <span className="rounded-xl bg-cell2/50">
      <span style={turn(i)} className={`journey-bar flex flex-col items-center gap-1.5 rounded-xl bg-cell2 py-2.5 text-title3 leading-none font-bold ${i === CHORDS.length - 1 ? 'shadow-ring' : ''}`}>
        {chord}
        {shape && <Glyph shape={shape} width={34} />}
      </span>
    </span>
  );
};

const SAYS = 'A guitar lesson plays on a computer. Arpely Helper turns it into a song: the chords G, D, E minor and C, and a strumming pattern.';

/** `away`: the computer is another device than this one, so the song is drawn on a phone. */
export function Example({ away }: { away: boolean }) {
  const [run, setRun] = useState(0);
  return (
    <div className={`journey relative mx-auto [--journey-ground:var(--sheet-bg,var(--cell))] ${away ? 'max-w-[36dvh]' : 'max-w-[50dvh]'}`}>
      <div key={run} role="img" aria-label={SAYS}>
        <Laptop>
          {CHORDS.map((chord, i) => <b key={chord} style={turn(i)} className={`journey-chord absolute right-[6%] bottom-[12%] ${CHIP}`}>{chord}</b>)}
          <span className="journey-time absolute inset-x-0 bottom-0 h-1 bg-tint" />
        </Laptop>
        {CHORDS.map((chord, i) => <span key={chord} style={turn(i)} className={`journey-sink absolute top-[45.5cqw] right-[9.5%] -translate-y-full ${CHIP}`}>{chord}</span>)}
        <div className={`mx-auto mt-4 ${away ? 'w-3/5 rounded-stage border-6 border-(--cam) bg-(--sheet-cell) p-2 pt-12' : 'rounded-card bg-(--sheet-cell) p-2 pt-12 lg:bg-(--desk-panel)'}`}>
          <div className={`grid gap-1.5 ${away ? 'grid-cols-2' : 'grid-cols-4'}`}>{CHORDS.map((chord, i) => <Bar key={chord} chord={chord} i={i} />)}</div>
          <div className="journey-rest px-2 text-center pt-2.5 pb-1 text-subhead font-semibold text-label2">
            <span className="tracking-wide">{STRUM.map((s) => ARROW[s]).join('')}</span>
          </div>
        </div>
      </div>
      <button type="button" aria-label="Play again" onClick={() => setRun(run + 1)} className="journey-rest press absolute top-4 left-[8%] grid size-11 place-items-center rounded-full bg-(--video-chip) text-(--on-video) motion-reduce:hidden">
        <ArrowClockwise size={20} aria-hidden />
      </button>
    </div>
  );
}
