import { Kbd } from './Kbd';
import { Metronome } from './icons';
import { Drum } from './mediaIcons';

/** The beat dots: the first a touch larger, the heard one lit. Off, hollow: an empty bar a tap fills. */
function Beats({ on, beat, big, tight, beats }: { on: boolean; beat: number | null; big: boolean; tight: boolean; beats: number }) {
  // A long bar (a riff's 16-slot bar has 8 clicks) in a three-way phone row folds into two rows, a half-bar
  // each, so the chip keeps the width of a four-click bar.
  const packed = tight && beats > 4;
  const [first, rest] = big ? ['size-3', 'size-2.5'] : packed ? ['size-2', 'size-1.5'] : tight ? ['size-2', 'size-1.5'] : ['size-2.5', 'size-2'];
  return (
    <span className={packed ? 'grid grid-flow-row place-items-center gap-1' : `flex items-center ${tight ? 'gap-1' : 'gap-1.5'}`} style={packed ? { gridTemplateColumns: `repeat(${Math.ceil(beats / 2)}, auto)` } : undefined} aria-hidden>
      {Array.from({ length: beats }, (_, i) => (
        <span key={i} className={`rounded-full ${i === 0 ? first : rest} ${!on ? 'shadow-[inset_0_0_0_1.5px_var(--label3-graphic)]' : beat === i ? 'bg-tint' : 'bg-label3-graphic'}`} />
      ))}
    </span>
  );
}

type Props = {
  on: boolean;
  /** The beat is played on drums in place of the click. */
  drums?: boolean;
  /** The beat being heard, 0-based in the bar; null lights none. */
  beat: number | null;
  beats: number;
  /** Desktop size and keycap. */
  big: boolean;
  disabled?: boolean;
  onClick: () => void;
  /** Extra layout for where it sits. */
  className?: string;
  /** The keycap at the far edge of a full-width toggle (a side card) rather than beside the dots (a chip row). */
  keyAtEdge?: boolean;
  /** Phone chip rows that share 320px three ways: smaller dots, less padding. */
  tight?: boolean;
};

/**
 * Every drill's metronome switch: the glyph and the bar's beats as dots, so the click can be seen as well
 * as heard. On, it takes the tint like the drills' other toggles; the dots light only while it's on.
 */
export function MetronomeToggle({ on, drums = false, beat, beats, big, disabled, onClick, className = '', keyAtEdge = true, tight = false }: Props) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={drums ? 'Drums' : 'Metronome'}
      disabled={disabled}
      onClick={onClick}
      className={`press flex h-11 shrink-0 items-center rounded-full font-semibold ${tight ? 'gap-2 px-3' : 'gap-2.5 px-3.5'} disabled:opacity-50 ${big ? 'text-callout' : 'text-subhead'} ${on ? 'bg-tint/15 text-tint-text shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--tint)_55%,transparent)]!' : 'bg-cell text-label2 shadow-[inset_0_0_0_1px_var(--sep)]!'} ${className}`}
    >
      {drums ? <Drum size={18} weight="bold" aria-hidden /> : <Metronome size={18} weight="bold" aria-hidden />}
      <Beats on={on} beat={on ? beat : null} big={big} tight={tight && !big} beats={beats} />
      {/* A disabled toggle answers no key, so it names none. */}
      {big && !disabled && (
        <span className={keyAtEdge ? 'ml-auto' : ''}>
          <Kbd>M</Kbd>
        </span>
      )}
    </button>
  );
}
