import { useEffect, useRef } from 'react';
import { WarningCircle } from '../../ui/icons';
import { NO_CHORD, piecesOf, type Piece } from '../../plan/lessonChart';
import type { LessonSong } from '../../store/lessonSong';
import { ChordName, nameSize } from '../BarChords';
import { ARROW } from '../parts';
import { partWith, sayLength, strumOf } from './edits';

/* The song as it will be practised, which is also where it is corrected: every chord opens on a tap, marked or not, since a mistake can be anywhere. */

type ChartProps = { song: LessonSong; picked: readonly string[]; onPick?: (chord: string) => void };

const markedIn = (song: LessonSong) => new Set(song.doubts.flatMap((d) => d.chords ?? []));

function Bar({ pieces, song, picked, marked, onPick }: ChartProps & { pieces: readonly Piece[]; marked: ReadonlySet<string> }) {
  const left = song.beatsPerBar - pieces.reduce((n, p) => n + p.beats, 0);
  return (
    <li className="flex min-h-14 min-w-0 gap-px overflow-hidden rounded-xl bg-cell2">
      {pieces.map((p) => {
        const name = p.of.name ?? NO_CHORD;
        const on = picked.includes(p.of.id);
        const doubt = marked.has(p.of.id);
        const Cell = onPick ? 'button' : 'div';
        return (
          <Cell
            key={p.of.id}
            data-chord={p.of.id}
            {...(onPick ? { type: 'button' as const, onClick: () => onPick(p.of.id), 'aria-label': `${name}, ${sayLength(p.of.beats, song.beatsPerBar)}${p.first ? '' : ', still sounding'}${doubt ? ', to check' : ''}`, 'aria-pressed': on } : {})}
            style={{ flex: p.beats }}
            className={`@container relative grid min-h-14 min-w-0 place-items-center rounded-xl ${on ? 'bg-tint text-on-tint' : doubt ? 'dashed-tint' : ''} ${onPick ? 'press' : ''}`}
          >
            {/* A chord that is still sounding keeps its name, lighter: an empty bar would read as nothing to play. */}
            <span className={`whitespace-nowrap ${p.first ? 'font-semibold' : on ? '' : 'text-label2'}`} style={{ fontSize: nameSize(name, '1.0625rem', 8) }}>
              <ChordName c={name} />
            </span>
            {doubt && p.first && !on && <WarningCircle size={14} weight="fill" className="absolute top-1 right-1 text-tint" aria-hidden />}
          </Cell>
        );
      })}
      {left > 0.01 && <span aria-hidden className="song-tail" style={{ flex: left }} />}
    </li>
  );
}

const sayArrows = (slots: string) => [...slots].map((c) => (c === 'D' || c === 'U' || c === 'X' ? ARROW[c] : '·')).join(' ');

export function Chart({ song, picked, onPick, onStrum, follow }: ChartProps & { onPick: (chord: string) => void; onStrum: (part: string) => void; /** Keeps the chord in question in view, where the chart sits beside the question. */ follow: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const [at] = picked;
  useEffect(() => {
    if (!at || !follow) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    root.current?.querySelector(`[data-chord="${CSS.escape(at)}"]`)?.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
  }, [at, follow]);
  const marked = markedIn(song);
  return (
    <div ref={root} className="grid gap-6">
      {song.sections.map((p) => {
        const strum = strumOf(song, p);
        return (
          <section key={p.id} aria-label={p.label}>
            <div className="mb-2 flex min-h-11 flex-wrap items-center justify-between gap-x-3 px-1">
              <h3 className="min-w-0 text-body font-semibold wrap-anywhere">{p.label}</h3>
              {strum && (strum.slots || strum.picking) && (
                <button type="button" aria-label={`Change the strum in ${p.label}`} onClick={() => onStrum(p.id)} className="press hover-fill num h-11 rounded-full px-2 text-subhead text-tint-text">
                  {strum.slots ? sayArrows(strum.slots) : 'Picked'}
                </button>
              )}
            </div>
            <ol className="grid grid-cols-4 gap-1.5">
              {piecesOf(p, song.beatsPerBar).map((pieces, i) => <Bar key={i} pieces={pieces} song={song} picked={picked} marked={marked} onPick={onPick} />)}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

const AROUND = 4;

/** On a phone the chart is below the question, so the question carries the four bars it is about. */
export function Nearby({ song, picked }: { song: LessonSong; picked: readonly string[] }) {
  const [first] = picked;
  const part = partWith(song, first);
  if (!part) return null;
  const bars = piecesOf(part, song.beatsPerBar);
  const hit = bars.findIndex((b) => b.some((p) => p.of.id === first));
  const from = Math.max(0, Math.min(hit - 1, bars.length - AROUND));
  return (
    <ol aria-hidden className="mb-3 grid grid-cols-4 gap-1.5">
      {bars.slice(from, from + AROUND).map((pieces, i) => <Bar key={from + i} pieces={pieces} song={song} picked={picked} marked={new Set()} />)}
    </ol>
  );
}
