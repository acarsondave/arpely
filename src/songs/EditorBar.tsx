import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CaretLeft, CaretRight, Trash, X } from '../ui/icons';
import { InfoTip } from '../ui/InfoTip';
import { KeyHint } from '../ui/Kbd';
import { radioKeys } from '../ui/radioKeys';
import { useShortcuts } from '../app/shortcuts';
import { chordsOf, partAt, type Chorded } from '../plan/barChords';
import { isChord, KNOWN_CHORDS, SHAPES, type ChordName as Name } from '../store/chords';
import { ChordName } from './BarChords';
import { StrumEditor, type Sel } from './EditorChart';
import * as ed from './mine';

/* The panel for the bar being edited, docked under the chart on a phone and beside it on desktop. */

const HEARD: readonly string[] = KNOWN_CHORDS;
const ROOTS = ['A', 'Ab', 'B', 'Bb', 'C', 'C#', 'D', 'E', 'Eb', 'F', 'F#', 'G', 'G#'];
const root = (c: string) => ROOTS.indexOf(c.slice(0, /[b#]/.test(c.charAt(1)) ? 2 : 1));
/** The chords behind "More", by root. */
const OTHERS = Object.keys(SHAPES).filter(isChord).filter((c) => !HEARD.includes(c)).sort((a, b) => root(a) - root(b));

/** The bar's beats, each a place its chord can change. A beat that starts a chord shows it; the ones it rings through show a dash. */
function Beats({ bar, beats, at, onPick, desk }: { bar: Chorded; beats: number; at: number; onPick: (beat: number) => void; desk: boolean }) {
  const chords = chordsOf(bar);
  return (
    <div className="mt-3">
      <div className={`flex items-center gap-1 font-semibold text-label2 ${desk ? 'text-subhead' : 'text-footnote'}`}>
        Chords
        <InfoTip text={`To change chord partway, ${desk ? 'click' : 'tap'} the beat it changes on, then pick the chord.`} label="About chords in a bar" />
      </div>
      <div className="mt-1.5 grid gap-1" style={{ gridTemplateColumns: `repeat(${beats}, minmax(0, 1fr))` }} role="radiogroup" aria-label="Beat" onKeyDown={radioKeys(beats)}>
        {Array.from({ length: beats }, (_, beat) => {
          const starts = chords.find((c) => c.at === beat)?.chord;
          const on = beat === at;
          return (
            <button key={beat} type="button" role="radio" tabIndex={on ? 0 : -1} aria-checked={on} aria-label={`Beat ${beat + 1}, ${chords[partAt(bar, beat)]?.chord ?? bar.chord}`} onClick={() => onPick(beat)} className={`press num flex h-12 min-w-0 flex-col items-center justify-center rounded-xl leading-none font-bold ${on ? 'bg-tint text-on-tint' : starts ? 'hover-fill bg-cell2 text-label' : 'hover-fill text-label2 ring-1 ring-sep ring-inset'}`}>
              <span className="text-footnote font-semibold">{beat + 1}</span>
              <span className="mt-0.5 text-callout">{starts ? <ChordName c={starts} /> : '–'}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function BarChordEditor({ bar, beats, more, setMore, onBeat, onPick, desk }: { bar: Chorded<Name>; beats: number; more: boolean; setMore: (on: boolean) => void; onBeat: () => void; onPick: (beat: number, c: Name) => void; desk: boolean }) {
  const [beat, setBeat] = useState(0);
  const now = chordsOf(bar)[partAt(bar, beat)]?.chord ?? bar.chord;
  const other = HEARD.includes(now) ? null : now;
  const others = useRef<HTMLDivElement>(null);
  // The list opens on the chord picked from it, which may be well down.
  useEffect(() => {
    if (more) others.current?.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [more]);
  // One Tab stop a group: the picked chord, or the first where the pick is in the other group.
  const pick = (c: Name, i: number, all: readonly Name[]) => (
    <button key={c} type="button" role="radio" tabIndex={c === now || (i === 0 && !all.includes(now)) ? 0 : -1} aria-checked={c === now} aria-label={c} onClick={() => onPick(beat, c)} className={`press h-12 w-full rounded-xl text-title3 font-bold ${c === now ? 'bg-tint text-on-tint' : 'hover-fill bg-cell2 text-label'}`}>
      <ChordName c={c} />
    </button>
  );
  return (
    <>
      <Beats bar={bar} beats={beats} at={beat} onPick={(b) => { setBeat(b); onBeat(); }} desk={desk} />
      <div className="mt-3 grid grid-cols-5 gap-2" role="radiogroup" aria-label={`Chord on beat ${beat + 1}`} onKeyDown={radioKeys(5)}>
        {KNOWN_CHORDS.map(pick)}
        {/* The tenth place opens the rest; closed, it wears a chord picked from them. */}
        <button type="button" aria-expanded={more} aria-label={other && !more ? `More chords, ${other} picked` : 'More chords'} onClick={() => setMore(!more)} className={`press h-12 w-full rounded-xl font-semibold ${other && !more ? 'bg-tint text-title3 font-bold text-on-tint' : 'hover-fill bg-cell2 text-callout text-label2'}`}>
          {more ? 'Less' : other ? <ChordName c={other} /> : 'More'}
        </button>
      </div>
      {more && (
        <div ref={others} className="thin-scroll fade-more -mx-1 mt-1 grid max-h-44 grid-cols-5 gap-2 overflow-y-auto p-1" role="radiogroup" aria-label={`Other chords on beat ${beat + 1}`} onKeyDown={radioKeys(5)}>
          {OTHERS.map(pick)}
        </div>
      )}
    </>
  );
}

/** The selected bar: its chords, its strum, and moving or deleting it. */
export function BarPanel({ d, sel, setSel, set, desk }: { d: ed.Draft; sel: Sel; setSel: (s: Sel | null) => void; set: (f: (d: ed.Draft) => ed.Draft) => void; desk: boolean }) {
  const s = d.sections[sel.si];
  const bar = s?.bars[sel.bi];
  const count = s?.bars.length ?? 0;
  const [more, setMore] = useState(false);
  // On a phone the panel takes the lower half of the screen, so the bar it edits scrolls clear of it.
  useEffect(() => {
    if (!desk) document.querySelector('[data-editing]')?.scrollIntoView({ block: 'nearest' });
  }, [desk, sel.si, sel.bi, more]);
  const move = (by: number) => {
    const to = sel.bi + by;
    if (to < 0 || to >= count) return;
    set((x) => ed.moveBar(x, sel.si, sel.bi, by));
    setSel({ ...sel, bi: to });
  };
  const remove = () => {
    set((x) => ed.removeBar(x, sel.si, sel.bi));
    setSel(null);
  };
  useShortcuts({ Escape: () => setSel(null), Backspace: remove, Delete: remove, ArrowLeft: () => move(-1), ArrowRight: () => move(1) }, { enabled: desk });
  if (!s || !bar) return null;
  const name = ed.sectionName(s, sel.si);
  const tool = 'press hover-fill grid size-11 place-items-center rounded-full bg-cell2 disabled:text-label3';
  const tools: [string, string[], ReactNode, () => void, boolean?, string?][] = [
    ['Move bar earlier', ['←'], <CaretLeft size={18} weight="bold" />, () => move(-1), sel.bi === 0],
    ['Move bar later', ['→'], <CaretRight size={18} weight="bold" />, () => move(1), sel.bi === s.bars.length - 1],
    ['Delete bar', ['⌫'], <Trash size={18} />, remove, false, 'text-bad'],
    ['Close bar editor', ['Esc'], <X size={18} weight="bold" />, () => setSel(null), false, 'text-label2'],
  ];
  return (
    <section
      className={`b3-in ${desk ? 'shrink-0 rounded-panel bg-cell p-4 shadow-[inset_0_0_0_2px_color-mix(in_oklab,var(--tint)_45%,transparent)]' : 'flex min-h-0 flex-col rounded-t-panel border-t border-sep bg-cell px-4 pt-3 shadow-lg'}`}
      role="group"
      aria-label={`${name}, bar ${sel.bi + 1}`}
    >
      <div className="flex shrink-0 items-center gap-1.5">
        <span className="flex min-w-0 flex-1 text-body font-semibold whitespace-pre">
          <span className="truncate">{name}</span> · bar {sel.bi + 1}
        </span>
        {tools.map(([label, keys, icon, run, off, tone]) => (
          <KeyHint key={label} label={label} keys={keys} side={keys[0] === 'Esc' ? 'top-end' : 'top'}>
            <button type="button" aria-label={label} disabled={off} onClick={run} className={`${tool} ${tone ?? ''}`}>
              {icon}
            </button>
          </KeyHint>
        ))}
      </div>
      {/* On a short phone this part scrolls, so the bar being edited still shows above. */}
      <div className={desk ? '' : 'thin-scroll -mx-4 min-h-0 overflow-y-auto overscroll-contain px-4 pb-[max(--spacing(6),env(safe-area-inset-bottom))]'}>
      {/* Keyed by bar, so another bar opens on its first beat. */}
      <BarChordEditor key={`${sel.si}-${sel.bi}`} bar={bar} beats={d.beatsPerBar} more={more} setMore={setMore} onBeat={() => set(ed.settle)} onPick={(beat, c) => set((x) => ed.setChord(x, sel.si, sel.bi, beat, c))} desk={desk} />
      <div className="mt-3">
        <StrumEditor d={d} strum={bar.strum ?? d.strum} onTap={(slot) => set((x) => ed.tapStroke(x, sel.si, sel.bi, slot))} desk={desk} />
      </div>
      </div>
    </section>
  );
}
