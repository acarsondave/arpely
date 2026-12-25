import { Chord } from '../ui/Chord';
import { ChordName } from './BarChords';

/** A song's chord shapes, two across, for the library's preview. */
export function ChordShapes({ chords }: { chords: readonly string[] }) {
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-card bg-sep" role="img" aria-label={`Shapes: ${chords.join(', ')}`}>
      {chords.map((c, i) => (
        // An odd last shape takes the whole row, so the grid never ends on an empty cell.
        <div key={c} aria-hidden className={`flex items-center justify-center gap-3 bg-cell py-3 ${i === chords.length - 1 && i % 2 === 0 ? 'col-span-2' : ''}`}>
          <span className="text-title1 font-bold"><ChordName c={c} scale={1} /></span>
          <Chord name={c} width={64} fingers={false} />
        </div>
      ))}
    </div>
  );
}
