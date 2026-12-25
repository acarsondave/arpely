import { useRef, useState, type ReactNode } from 'react';
import { UNKNOWN_BPM } from '../../plan/lessonChart';
import type { LessonSong } from '../../store/lessonSong';
import { Button } from '../../ui/Button';
import { ErrLine } from '../../ui/ErrLine';
import { Seg } from '../../ui/Seg';
import { Stepper } from '../../ui/parts';
import { ChordName } from '../BarChords';
import { addAfter, changeChords, chordNames, chordOf, partWith, recount, removeChord, sayLength, setCapo, setCount, setSpeed, type Edit } from './edits';

/* The editors for what a tap on the chart or on a fact opens. Each changes the song at once: the chart is the preview. */

export type EditorProps = { song: LessonSong; edit: (to: Edit) => void };

const Line = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex min-h-12 items-center justify-between gap-3">
    <span className="text-callout text-label2">{label}</span>
    {children}
  </div>
);

const pill = (on: boolean) => `press h-11 min-w-11 rounded-full px-3.5 font-semibold ${on ? 'bg-tint text-on-tint' : 'hover-fill bg-cell2 text-label'}`;

/** A root, what a player writes after it, and a bass note: no diagram is needed for a chord to be in the song. */
const CHORD = /^[A-G][#b]?(?:maj|min|dim|aug|sus|add|no|M|m|[#b+()°ø-]|\/?\d+)*(?:\/[A-G][#b]?)?$/;
/** Typed in small letters it is still a chord: "am" is Am. */
const asChord = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const MAX_BEATS = 64;

export function ChordEditor({ song, chords, edit, onGone }: EditorProps & { chords: readonly string[]; onGone: () => void }) {
  const [first = ''] = chords;
  const now = chordOf(song, first);
  const [typed, setTyped] = useState('');
  const [was, setWas] = useState<{ from: string; to: string } | null>(null);
  if (!now) return null;
  const odd = typed !== '' && !CHORD.test(asChord(typed));
  const name = (to: string) => {
    setTyped('');
    if (to === now.name) return;
    setWas(now.name === null ? null : { from: now.name, to });
    edit((l) => changeChords(l, chords, { name: to }));
  };
  const alike = was ? song.sections.flatMap((p) => p.chords.flatMap((c) => (c.name === was.from ? [c.id] : []))) : [];
  const typedIn = () => typed && !odd && name(asChord(typed));
  return (
    <div>
      <div role="group" aria-label="Chord" className="flex flex-wrap gap-1.5">
        {chordNames(song).map((c) => (
          <button key={c} type="button" aria-label={c} aria-pressed={c === now.name} onClick={() => name(c)} className={`${pill(c === now.name)} text-callout`}>
            <ChordName c={c} />
          </button>
        ))}
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value.trim())}
          onKeyDown={(e) => e.key === 'Enter' && typedIn()}
          onBlur={typedIn}
          aria-label="Another chord"
          aria-invalid={odd}
          placeholder="Other"
          autoCapitalize="words"
          autoComplete="off"
          spellCheck={false}
          className="h-11 w-24 rounded-full bg-cell2 px-4 text-callout font-semibold text-label placeholder:font-normal placeholder:text-label3"
        />
      </div>
      {odd && <ErrLine className="mt-2">Write it like Am, F#m or Dmaj7.</ErrLine>}
      {was && alike.length > 0 && (
        <Button size="desk" kind="tonal" className="mt-2.5" onClick={() => { edit((l) => changeChords(l, alike, { name: was.to })); setWas(null); }}>
          Change the other {alike.length === 1 ? was.from : `${alike.length} ${was.from}s`} to {was.to}
        </Button>
      )}
      <p className="mt-4 mb-1.5 text-footnote text-label2">How long</p>
      <div role="group" aria-label="How long" className="flex flex-wrap gap-1.5">
        {[song.beatsPerBar / 2, ...[1, 2, 3, 4].map((n) => n * song.beatsPerBar)].filter(Number.isInteger).map((beats) => (
          <button key={beats} type="button" aria-pressed={beats === now.beats} onClick={() => edit((l) => changeChords(l, chords, { beats }))} className={`${pill(beats === now.beats)} num text-subhead`}>
            {sayLength(beats, song.beatsPerBar)}
          </button>
        ))}
      </div>
      <Line label="Or in beats">
        <Stepper label="length" value={now.beats} format={(n) => Number(n.toFixed(2))} min={1} max={MAX_BEATS} onChange={(beats) => edit((l) => changeChords(l, chords, { beats: Math.round(beats) }))} />
      </Line>
      {/* Only for one chord: with several open, which of them would go? */}
      {chords.length === 1 && (
        <div className="mt-2 flex flex-wrap gap-2">
          <Button size="desk" kind="line" onClick={() => edit((l) => addAfter(l, first))}>Add a chord after</Button>
          <Button size="desk" kind="line" disabled={partWith(song, first)?.chords.length === 1} onClick={() => { edit((l) => removeChord(l, first)); onGone(); }}>Remove</Button>
        </div>
      )}
    </div>
  );
}

const MIN_BPM = 30;
const MAX_BPM = 260;
const TAPS_KEPT = 8;
const TAPS_NEEDED = 4;
/** A gap this long starts a new count. */
const NEW_COUNT_MS = 2500;

export function SpeedEditor({ song, edit }: EditorProps) {
  const taps = useRef<number[]>([]);
  const [count, setCountIn] = useState(0);
  const bpm = song.bpm ?? UNKNOWN_BPM;
  const to = (n: number) => edit((l) => setSpeed(l, Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(n)))));
  const tap = () => {
    const now = performance.now();
    const last = taps.current.at(-1);
    taps.current = last !== undefined && now - last < NEW_COUNT_MS ? [...taps.current, now].slice(-TAPS_KEPT) : [now];
    setCountIn(taps.current.length);
    const [from] = taps.current;
    if (from !== undefined && taps.current.length >= TAPS_NEEDED) to((60_000 * (taps.current.length - 1)) / (now - from));
  };
  const known = song.bpm !== null;
  return (
    <div>
      <Line label="Speed">
        <Stepper label="speed" unit={known ? 'bpm' : undefined} format={(n) => (known ? n : 'Not known')} value={Math.round(bpm)} min={MIN_BPM} max={MAX_BPM} onChange={to} />
      </Line>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button size="desk" kind="tonal" onClick={tap}>{count > 0 && count < TAPS_NEEDED ? `Keep tapping, ${TAPS_NEEDED - count} more` : 'Tap the beat'}</Button>
        <Button size="desk" kind="line" disabled={!known || bpm / 2 < MIN_BPM} onClick={() => edit((l) => recount(l, 0.5))}>Half{known && ` (${Math.round(bpm / 2)})`}</Button>
        <Button size="desk" kind="line" disabled={!known || bpm * 2 > MAX_BPM} onClick={() => edit((l) => recount(l, 2))}>Double{known && ` (${Math.round(bpm * 2)})`}</Button>
      </div>
    </div>
  );
}

const MAX_CAPO = 11;
export const CapoEditor = ({ song, edit }: EditorProps) => (
  <Line label="Capo">
    <Stepper label="capo" value={song.capo} min={0} max={MAX_CAPO} format={(n) => (n ? `Fret ${n}` : 'None')} onChange={(capo) => edit((l) => setCapo(l, capo))} />
  </Line>
);

export function CountEditor({ song, edit }: EditorProps) {
  // Every count is made from the strums as they were on opening, so trying one after another cuts nothing for good.
  const [from] = useState(song);
  const options = [...new Set([3, 4, 6, from.beatsPerBar])].sort((a, b) => a - b).map((n) => ({ value: String(n), label: n }));
  const to = (n: number) => edit(() => (n === from.beatsPerBar ? from : setCount(from, n)));
  return <Seg label="Beats in a bar" value={String(song.beatsPerBar)} onChange={(n) => to(Number(n))} options={options} />;
}
