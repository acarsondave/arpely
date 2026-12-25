import { useMemo } from 'react';
import { moveTo, nearest, type Grid } from './draft';
import { RiffLine } from './line';
import { handAt } from './hand';
import { finger, type Mark, type Note } from './model';
import { Rows } from './rows';
import { Fretboard } from './tab';
import { useLowPhone } from '../ui/media';
import { BarNav, Erase, Undo } from './TapGrid';

/* The riff editor's live preview (split from Editor.tsx). */

const uniq = (ns: readonly Note[]) => ns.filter((n, i) => ns.findIndex((m) => m.s === n.s && m.f === n.f) === i);
const NONE: Mark[] = [];
/** String spacing on a short phone, so all six rows of frets fit between the pinned staff and the footer. */
const TIGHT = 22;

type PreviewProps = {
  tab: { notes: Note[]; marks?: Mark[]; slots: number; bar: number; beat?: number };
  problem: boolean;
  /** Where a bad character in the pasted text sits on the staff. */
  err?: { s: number; t: number };
  /** The tap grid's state while tapping: its caret shows, and a tap on the staff moves it. */
  grid?: Grid;
  set: (f: (g: Grid) => Grid) => void;
  now?: number;
  desk: boolean;
  /** Show where the hand sits, for a riff that keeps it in one place. */
  hand: boolean;
};

export function Preview({ tab: { notes, marks = NONE, slots, bar, beat }, problem, err: at, grid, set, now, desk, hand }: PreviewProps) {
  const bars = Math.max(1, Math.ceil(slots / bar));
  const errS = at?.s;
  const errT = at && Math.min(at.t, slots - 1);
  const err = useMemo(() => (errS === undefined || errT === undefined ? undefined : { s: errS, t: errT }), [errS, errT]);
  // A bad character: a "?" at its string and slot, and that string's notes from there on can't be trusted yet.
  const live = useMemo(() => (err ? Object.fromEntries(notes.map((n, i) => [i, { st: n.s === err.s && n.t >= err.t ? ('missed' as const) : ('todo' as const) }])) : undefined), [notes, err]);
  const size = `${bars} ${bars === 1 ? 'bar' : 'bars'}`;
  const meta = problem ? (notes.length ? `${size} · 1 problem` : '1 problem') : notes.length ? `${notes.length} ${notes.length === 1 ? 'note' : 'notes'} · ${size}` : '';
  const hands = new Set(handAt(notes));
  const lo = Math.min(...hands, 24);
  const phoneTap = !!grid && !desk;
  const low = useLowPhone();
  // While it plays the rows follow the sound; stopped, they follow the caret.
  const around = grid && (now === undefined ? grid.caret : now);
  return (
    // Tapping on a short phone scrolls the frets; the staff they land on stays in sight above them.
    <section className={`min-w-0 rounded-panel bg-cell ${desk ? 'px-5 pb-3 pt-4' : phoneTap ? 'sticky top-0 z-10 px-3 pt-2 shadow-[0_8px_0_var(--canvas)]' : 'px-3 pb-2 pt-3'}`} aria-label="Preview">
      {phoneTap ? (
        <div className="flex items-center justify-between">
          <BarNav g={grid} set={set} />
          <span className="flex gap-1"><Erase g={grid} set={set} /><Undo g={grid} set={set} /></span>
        </div>
      ) : (
        <div className="mb-1 flex items-center gap-2">
          <h2 className={`font-bold ${desk ? 'text-headline' : 'text-subhead'}`}>Preview</h2>
          <span className="num text-footnote font-semibold text-label2">{meta}</span>
        </div>
      )}
      {grid || desk ? (
        <Rows
          notes={notes}
          marks={marks}
          slots={slots}
          bar={bar}
          beat={beat}
          err={err}
          caret={now === undefined ? grid?.caret : undefined}
          now={now}
          around={around}
          max={phoneTap ? 1 : 4}
          gap={phoneTap && low ? TIGHT : undefined}
          onPick={grid ? (t) => set((g) => moveTo(g, nearest(g, t))) : undefined}
        />
      ) : (
        // Phone: one line read left to right, sliding under the playhead while the preview plays.
        <RiffLine notes={notes} marks={marks} slots={slots} bar={bar} beat={beat} at={now} err={err} live={live} label={notes.length ? `Preview, ${notes.length} notes` : 'Empty tab'} />
      )}
      {desk && hand && hands.size === 1 && (
        <div className="mt-2 border-t border-sep pt-3">
          <div className="mb-1 text-footnote font-semibold text-label2">Where your hand sits</div>
          <Fretboard from={Math.max(0, lo - 3)} to={lo + 6} pos={[lo, lo + 3]} size="sm" next={uniq(notes).map((x) => ({ ...x, finger: finger(x.f, lo) }))} />
        </div>
      )}
    </section>
  );
}
