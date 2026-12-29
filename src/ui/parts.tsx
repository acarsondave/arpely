import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  ArrowsClockwise,
  ArrowsLeftRight,
  ChordBox,
  CircleDashed,
  Ear,
  Fretboard,
  HandGrabbing,
  Metronome,
  Minus,
  MusicNote,
  MusicNotes,
  Pick,
  Plus,
  SpeakerHigh,
  Timer,
  Waveform,
  type Icon,
  Stairs,
  Fingers,
} from './icons';
import { useDesktop } from './media';
import { DeskDialog, Sheet, SidePanel } from './overlays';
import { InfoTip } from './InfoTip';
import { LaneTile } from './Tile';
import { drillOf, type DrillKind } from '../store/model';

export const DRILL_ICON: Record<DrillKind, Icon> = {
  none: Timer,
  changes: ArrowsLeftRight,
  trainer: ChordBox,
  rotation: ArrowsClockwise,
  reinforce: HandGrabbing,
  timing: Metronome,
  pattern: Waveform,
  picking: Pick,
  finder: Fretboard,
  circle: CircleDashed,
  ear: SpeakerHigh,
  playback: Ear,
  chordtype: MusicNotes,
  nextchord: ArrowRight,
  scales: Stairs,
  spider: Fingers,
  song: MusicNote,
};

/** A task's tile: its drill's lane hue and glyph. */
export function DrillTile({ drill, size = 34 }: { drill: DrillKind; size?: number }) {
  const Glyph = DRILL_ICON[drill];
  return (
    <LaneTile lane={drillOf(drill).lane} size={size}>
      <Glyph size={Math.round(size * 0.56)} weight="bold" />
    </LaneTile>
  );
}

/** A finished drill's result as a short bar, in the done row: the fill is the score, 0-1. */
export const ScoreBar = ({ value, className = 'w-11' }: { value: number; className?: string }) => (
  <span className={`inline-block h-1.5 overflow-hidden ${className} rounded-full bg-cell2 align-middle`} aria-hidden>
    <span className="block h-full rounded-full bg-ok" style={{ width: `${Math.min(1, Math.max(0, value)) * 100}%` }} />
  </span>
);

/**
 * Chord names as small keycap-like chips (the routine's vocabulary, a task's chords). `line`: one row in the
 * parent's width, where chips that don't fit give way to a "+n" chip rather than dropping out unseen.
 * The "+n" opens the hidden names in an InfoTip, so touch and keyboard users can read them too.
 */
export function ChordChips({ names, size = 'md', line = false }: { names: readonly string[]; size?: 'sm' | 'md'; line?: boolean }) {
  const box = size === 'md' ? 'h-8 min-w-8 px-2 text-callout' : 'h-6 min-w-6 px-1.5 text-footnote';
  // Tighter than a chord chip, so a narrow window still has room for the first chord beside it.
  const moreBox = size === 'md' ? 'h-8 min-w-8 px-1.5 text-footnote' : 'h-6 min-w-6 px-1 text-footnote';
  const row = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(names.length);
  // With no chord beside it, a bare "+13" reads as "13 more than what?", so it says "13 chords", or a chord
  // glyph and "13" where that won't fit (the 85px 1440 header window); the tip still lists every name.
  const [lone, setLone] = useState<'whole' | 'word' | null>(null);
  const key = names.join(' ');
  useLayoutEffect(() => {
    const el = row.current;
    const room = el?.parentElement;
    if (!line || !el || !room) return;
    // Chips past the fit and the count sizers stay laid out (absolute, invisible), so every width is measurable.
    const sized = () => [...el.querySelectorAll<HTMLElement>('[data-more],[data-whole],[data-word],[data-chip]')];
    const fit = () => {
      const w = (k: string) => sized().filter((c) => k in c.dataset).map((c) => c.offsetWidth);
      const [more = 0] = w('more');
      const [whole = 0] = w('whole');
      const [word = 0] = w('word');
      const chips = w('chip');
      const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
      const all = chips.reduce((s, c) => s + c + gap, -gap);
      let k = chips.length;
      if (all > room.clientWidth) {
        let used = more;
        k = 0;
        while (k < chips.length && used + (chips[k] ?? 0) + gap <= room.clientWidth) used += (chips[k++] ?? 0) + gap;
      }
      setShown(k);
      setLone(k > 0 ? null : whole <= room.clientWidth ? 'whole' : word <= room.clientWidth ? 'word' : null);
    };
    fit();
    // Each chip too: a web-font swap or a text-size change resizes the chips without resizing the room.
    const watch = new ResizeObserver(fit);
    watch.observe(room);
    for (const c of sized()) watch.observe(c);
    document.fonts?.addEventListener('loadingdone', fit);
    return () => {
      watch.disconnect();
      document.fonts?.removeEventListener('loadingdone', fit);
    };
  }, [line, key]);
  const cut = line ? Math.min(shown, names.length) : names.length;
  const gone = 'invisible absolute';
  const hidden = names.slice(cut);
  const whole = `${names.length} chord${names.length === 1 ? '' : 's'}`;
  const wide = cut === 0 ? lone : null;
  const more = `num grid place-items-center rounded-lg font-semibold text-label2 shadow-[inset_0_0_0_1px_var(--sep)] ${moreBox}`;
  const count = wide ? (
    wide === 'whole' ? (
      <span className="whitespace-nowrap">{whole}</span>
    ) : (
      <span className="flex items-center gap-1">
        <ChordBox size={14} weight="bold" aria-hidden />
        {names.length}
      </span>
    )
  ) : (
    <>
      {/* Sized for its widest count, so "+9" growing to "+10" never overruns the fit. */}
      <span className="[grid-area:1/1]">+{hidden.length || names.length}</span>
      <span className="invisible [grid-area:1/1]">+{names.length}</span>
    </>
  );
  return (
    <span ref={row} role={line ? 'group' : 'img'} className={`flex gap-1.5 ${line ? 'relative flex-nowrap' : 'flex-wrap'}`} aria-label={`Chords: ${names.join(', ')}`}>
      {line && (
        <>
          <span className={`flex order-last shrink-0 ${hidden.length ? '' : gone}`}>
            {/* With nothing hidden it's an inert stand-in, kept only so an open tip closes. */}
            {hidden.length ? (
              <InfoTip text={hidden.join(', ')} label={wide ? whole : `+${hidden.length} more chord${hidden.length === 1 ? '' : 's'}`} className={`press hover-lift ${more} focus-visible:-outline-offset-2!`}>
                {count}
              </InfoTip>
            ) : (
              <span className={more}>{count}</span>
            )}
          </span>
          <span data-more aria-hidden className={`${more} ${gone}`}>
            +{names.length}
          </span>
          <span data-whole aria-hidden className={`${more} whitespace-nowrap ${gone}`}>
            {whole}
          </span>
          <span data-word aria-hidden className={`${more} ${gone}`}>
            <span className="flex items-center gap-1">
              <ChordBox size={14} weight="bold" />
              {names.length}
            </span>
          </span>
        </>
      )}
      {names.map((n, i) => (
        <span key={n} data-chip aria-hidden className={`grid shrink-0 place-items-center rounded-lg bg-cell2 font-bold ${box} ${i < cut ? '' : gone}`}>
          {n}
        </span>
      ))}
    </span>
  );
}

/**
 * − value + with 44px targets; see StepperFill for the fill.
 */
/** `cell` on a cell2 surface (desktop menus, the inspector); `flat` in a phone pop, whose stepped cell2 would show as a pill. */
type StepperFill = 'cell' | 'cell2' | 'flat';
const FILL: Record<StepperFill, string> = { cell: 'bg-cell', cell2: 'bg-cell2', flat: 'bg-(--cell2-flat)' };
export function Stepper({ value, label, unit, format, onChange, min, max, step = 1, fill = 'cell2' }: { value: number; label: string; unit?: string; format?: (v: number) => ReactNode; onChange: (v: number) => void; min: number; max: number; step?: number; fill?: StepperFill }) {
  return (
    <span className={`flex items-center rounded-full ${FILL[fill]}`} role="group" aria-label={label}>
      <button type="button" aria-label={`Less ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))} className="grid size-11 place-items-center text-tint-text disabled:text-label3">
        <Minus size={18} weight="bold" aria-hidden />
      </button>
      <span className="num min-w-14 text-center text-callout font-semibold" aria-live="polite">
        {format ? format(value) : value}
        {unit && <span className="ml-1 text-footnote font-normal text-label2">{unit}</span>}
      </span>
      <button type="button" aria-label={`More ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))} className="grid size-11 place-items-center text-tint-text disabled:text-label3">
        <Plus size={18} weight="bold" aria-hidden />
      </button>
    </span>
  );
}

/**
 * A labelled form field: the label is a small heading, the explanation (if any) is the InfoTip beside it.
 * `desk` is the desktop inspector's larger label; `grow` lets the field fill the pane, up to a cap.
 */
export function Field({ label, tip, children, desk = false, grow = false }: { label: string; tip?: ReactNode; children: ReactNode; desk?: boolean; grow?: boolean }) {
  return (
    <div className={grow ? 'flex max-h-80 min-h-0 flex-1 flex-col' : undefined}>
      <div className={`mb-1.5 flex min-h-6 items-center gap-1 px-1 ${desk ? 'text-subhead' : 'text-footnote'} font-semibold text-label2`}>
        {label}
        {tip}
      </div>
      {children}
    </div>
  );
}

type OverlayProps = { open: boolean; onClose: () => void; title: string; footer?: ReactNode; children: ReactNode; lead?: ReactNode; steady?: boolean };

/**
 * One flow, two forms: a bottom sheet on the phone; on desktop a dialog over Today (full tasks with
 * their own list) or a side panel (forms checked against the page).
 */
export function Overlay({ desk = 'dialog', size = 'md', setupKit, bare, ...p }: OverlayProps & { desk?: 'dialog' | 'side'; size?: 'sm' | 'md' | 'lg'; setupKit?: boolean; bare?: boolean }) {
  const desktop = useDesktop();
  if (!desktop) return <Sheet setupKit={setupKit} bare={bare} {...p} />;
  return desk === 'side' ? <SidePanel {...p} /> : <DeskDialog size={size} bare={bare} {...p} />;
}
