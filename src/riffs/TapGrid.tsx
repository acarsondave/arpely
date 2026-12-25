import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowUUpLeft, CaretLeft, CaretRight } from '../ui/icons';
import { useShortcuts } from '../app/shortcuts';
import { Kbd } from '../ui/Kbd';
import { Seg } from '../ui/Seg';
import { clear, gridSlots, moveTo, rest, stepCaret, tap, undo, type Grid } from './draft';
import { countRow } from './count';
import { handAt } from './hand';
import { STRINGS, type Note } from './model';

const FRETS = 15; // the neck an acoustic can reach; a pasted note above it adds its own frets
/** Drawn through the frets, thin e to thick E, so the rows are matched to the guitar by eye. */
const THICK = [1, 1.5, 2, 2.5, 3.5, 4.5];
/** How long a tapped note lasts, in beats, as far as this grid is cut. */
const lengths = (beat: number) =>
  ([[beat / 4, '¼'], [beat / 3, '⅓'], [beat / 2, '½'], [beat, '1'], [beat * 2, '2']] as const).flatMap(([slots, label]) =>
    // Thirds only where a beat is cut in three; quarters and thirds together would crowd the row.
    Number.isInteger(slots) && !(label === '⅓' && beat !== 3) ? [{ value: String(slots), label }] : [],
  );
const PILL = 'press h-11 rounded-full px-4 font-semibold';

/** Which bar the caret is in, and the way to another, over the staff on a phone and over the grid on desktop. */
export function BarNav({ g, set }: { g: Grid; set: (f: (g: Grid) => Grid) => void }) {
  const bar = Math.floor(g.caret / g.bar);
  const bars = gridSlots(g) / g.bar;
  const count = countRow({ ...g, slots: (bar + 1) * g.bar })[g.caret]?.text.replace('+', 'and');
  const written = g.notes.length ? Math.floor(Math.max(...g.notes.map((n) => n.t)) / g.bar) : -1;
  const step = 'press grid size-11 place-items-center rounded-full bg-cell2 disabled:text-label3';
  return (
    <div className="flex items-center gap-1">
      <button type="button" aria-label="Previous bar" disabled={bar === 0} onClick={() => set((x) => moveTo(x, (bar - 1) * x.bar))} className={step}>
        <CaretLeft size={18} weight="bold" aria-hidden />
      </button>
      <span className="num min-w-24 text-center text-subhead font-semibold slim-phone:min-w-10" role="status">Bar {bar + 1}<span className="slim-phone:sr-only"> of {bars}</span>{count && <span className="sr-only">, next note on {Math.floor((g.caret % g.bar) / g.beat) + 1}{/^\d/.test(count) ? '' : ` ${count}`}</span>}</span>
      {/* One bar past the last note is where the next one gets written. */}
      <button type="button" aria-label="Next bar" disabled={bar > written} onClick={() => set((x) => moveTo(x, (bar + 1) * x.bar))} className={step}>
        <CaretRight size={18} weight="bold" aria-hidden />
      </button>
    </div>
  );
}

/** Takes out the notes at the caret. */
export function Erase({ g, set }: { g: Grid; set: (f: (g: Grid) => Grid) => void }) {
  return <button type="button" disabled={!g.notes.some((n) => n.t === g.caret)} onClick={() => set(clear)} className={`${PILL} bg-cell2 disabled:text-label3 max-lg:px-3`}>Erase</button>;
}

export function Undo({ g, set, desk }: { g: Grid; set: (f: (g: Grid) => Grid) => void; desk?: boolean }) {
  return (
    <button type="button" aria-label="Undo" disabled={!g.undo.length} onClick={() => set(undo)} className="press flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full bg-cell2 px-3 font-semibold disabled:text-label3">
      <ArrowUUpLeft size={18} weight="bold" aria-hidden />
      {desk && <Kbd>⌫</Kbd>}
    </button>
  );
}

/** Tap grid: a fret cell per string. A tap drops a note at the caret and moves the caret on. */
export function TapGrid({ g, set, onTap, desk }: { g: Grid; set: (f: (g: Grid) => Grid) => void; /** Sounds the note. */ onTap: (n: Omit<Note, 't'>) => void; desk: boolean }) {
  // Where the hand is at the caret: at the note before it, or the first when there is none.
  const hands = handAt(g.notes);
  const before = g.notes.findLastIndex((n) => n.t <= g.caret);
  const lo = hands[Math.max(0, before)] ?? 1;
  const frets = Array.from({ length: Math.max(FRETS, ...g.notes.map((n) => n.f)) + 1 }, (_, f) => f);
  // Lit: the notes just tapped, or the ones under a caret moved back to fix them.
  const here = g.notes.filter((n) => n.t === (g.last ?? g.caret));
  const type = desk ? 'text-callout' : 'text-subhead';
  useShortcuts(
    { Backspace: () => set(undo), Delete: () => set(clear), ArrowLeft: () => set((x) => stepCaret(x, -1)), ArrowRight: () => set((x) => stepCaret(x, 1)) },
    { enabled: desk },
  );
  // A phone shows part of the neck: open on the frets this tab uses, and leave it where the player scrolls it after that.
  const neck = useRef<HTMLDivElement>(null);
  const opened = useRef(lo);
  useEffect(() => {
    const cell = neck.current?.querySelector<HTMLElement>(`[data-fret="${Math.max(0, opened.current - 1)}"]`);
    if (neck.current && cell && opened.current > 2) neck.current.scrollLeft = cell.offsetLeft - 32;
  }, []);
  // One Tab stop for the whole neck: arrows move over it from the low E, where most riffs start.
  const [at, setAt] = useState({ s: STRINGS.length - 1, f: lo > 1 ? lo : 0 });
  const roam = (e: KeyboardEvent) => {
    const by = ({ ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] } as Record<string, [number, number] | undefined>)[e.key];
    if (!by || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    const s = Math.min(STRINGS.length - 1, Math.max(0, at.s + by[0]));
    const f = Math.min(frets.length - 1, Math.max(0, at.f + by[1]));
    neck.current?.querySelector<HTMLElement>(`[data-cell="${s}-${f}"]`)?.focus();
  };
  return (
    <div className="min-w-0 rounded-panel bg-cell p-3 max-lg:py-2">
      {desk && <div className={`mb-2 flex items-center gap-2 ${type}`}><BarNav g={g} set={set} /><span className="ml-auto flex gap-2"><Erase g={g} set={set} /><Undo g={g} set={set} desk /></span></div>}
      <div className={`mb-3 flex flex-wrap items-center gap-2 max-lg:mb-1 ${type}`}>
        <div className="flex items-center gap-2"><Seg label="Note length in beats" options={lengths(g.beat)} value={String(g.len)} onChange={(v) => set((x) => ({ ...x, len: Number(v) }))} className={lengths(g.beat).length > 3 ? 'w-40' : 'w-32'} /><span className={`font-semibold text-label2 ${lengths(g.beat).length > 3 ? 'max-lg:hidden' : ''}`} aria-hidden>{g.len > g.beat ? 'beats' : 'beat'}</span></div>
        <button type="button" onClick={() => set(rest)} className={`${PILL} bg-cell2 max-lg:px-3`}>Skip</button>
        <button type="button" aria-pressed={g.stack} onClick={() => set((x) => ({ ...x, stack: !x.stack }))} className={`${PILL} max-lg:px-3 ${g.stack ? 'bg-tint/15 text-tint-text shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--tint)_55%,transparent)]' : 'bg-cell2'}`}>Together</button>
      </div>
      <div ref={neck} className="thin-scroll relative overflow-x-auto overscroll-x-contain">
        <div className="grid gap-1" style={{ gridTemplateColumns: `calc(var(--spacing) * ${desk ? 7 : 5.5}) repeat(${frets.length}, minmax(calc(var(--spacing) * ${desk ? 9 : 12}),1fr))` }} role="group" aria-label="Fret grid. Tap a fret to add it at the caret; arrow keys move over the frets." onKeyDown={roam}>
          <span className="sticky left-0 z-1 bg-cell" />
          {frets.map((f) => (
            <span key={f} data-fret={f} className={`num text-center text-footnote font-semibold ${f >= lo && f <= lo + 3 ? 'text-tint-text' : 'text-label2'}`} aria-hidden>{f}</span>
          ))}
          {STRINGS.map((n, s) => [
            <span key={`l${s}`} className="num sticky left-0 z-1 grid items-center bg-cell text-footnote font-semibold text-label2" aria-hidden>{n}</span>,
            ...frets.map((f) => {
              const hit = here.some((x) => x.s === s && x.f === f);
              return (
                <button type="button" key={`${s}-${f}`} data-cell={`${s}-${f}`} tabIndex={at.s === s && at.f === f ? 0 : -1} onFocus={() => setAt({ s, f })} aria-label={`${n} string, fret ${f}`} onClick={() => { set((x) => tap(x, s, f)); onTap({ s, f }); }}
                  className={`press num relative grid h-11 min-w-0 place-items-center rounded-lg font-bold ${type} ${hit ? 'bg-tint text-on-tint' : f >= lo && f <= lo + 3 ? 'bg-tint/10 text-label' : 'bg-cell2/70 text-label2'}`}>
                  {!hit && <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 bg-label3-graphic/50" style={{ height: THICK[s] }} aria-hidden />}
                  {/* On a short phone the row of fret numbers scrolls under the pinned staff, so each fret says its own. */}
                  {hit ? f : <span className="relative opacity-0 compact-phone:opacity-100 [@media(hover:hover)]:hover:opacity-100">{f}</span>}
                </button>
              );
            }),
          ])}
        </div>
      </div>
    </div>
  );
}
