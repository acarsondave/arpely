import { Chord } from '../ui/Chord';
import { ChordName } from './BarChords';

/** Now and next: the only place the fingering lives. Size, not words, says which is which. */
export function DeskNowNext({ now, next }: { now: string; next: string }) {
  return (
    <section className="flex min-h-0 flex-1 flex-col rounded-panel bg-cell" aria-label={`Now ${now}, next ${next}`}>
      <div className="flex min-h-0 flex-1 items-center justify-center gap-[clamp(--spacing(3),1.6vw,--spacing(8))] px-5 py-3" aria-hidden>
        <span className="leading-none font-bold tracking-tight text-tint-text" style={{ fontSize: 'clamp(64px, min(5.4vw, 10vh), 120px)' }}>
          <ChordName c={now} />
        </span>
        <div className="min-h-0" style={{ width: 'clamp(112px, min(10vw, 24vh), 248px)', aspectRatio: '4 / 5', ['--chord-max' as string]: '300px' }}>
          <Chord name={now} fit />
        </div>
      </div>
      <div className="flex shrink-0 items-center justify-center gap-[clamp(--spacing(3),1.4vw,--spacing(6))] border-t border-sep px-5 py-2" aria-hidden>
        <span className="leading-none font-bold text-label2" style={{ fontSize: 'clamp(36px, min(2.8vw, 5vh), 56px)' }}>
          <ChordName c={next} />
        </span>
        <div style={{ width: 'clamp(56px, min(4.6vw, 10vh), 104px)', aspectRatio: '4 / 5', ['--chord-max' as string]: '120px' }}>
          <Chord name={next} fit fingers={false} />
        </div>
      </div>
    </section>
  );
}

/** Not following the recording (untimed): the song's shapes instead of now and next. */
export function Shapes({ chords }: { chords: readonly string[] }) {
  return (
    <section className="grid min-h-0 flex-1 grid-cols-2 gap-px overflow-hidden rounded-panel bg-sep" aria-label={`Chords in this song: ${chords.join(', ')}`}>
      {chords.map((c) => (
        <div key={c} aria-hidden className="flex min-h-0 items-center justify-center gap-3 bg-cell px-3 py-2">
          <span className="text-title1 font-bold">
            <ChordName c={c} />
          </span>
          <div className="min-h-0" style={{ width: 'clamp(56px, min(4.6vw, 11vh), 96px)', aspectRatio: '4 / 5', ['--chord-max' as string]: '120px' }}>
            <Chord name={c} fit fingers={false} />
          </div>
        </div>
      ))}
    </section>
  );
}
