import { Check, PushPin } from '../ui/icons';
import { KeyHint } from '../ui/Kbd';
import type { Headstock as Layout } from './tuning';

import { artFor, type KeySide } from '../ui/headstockArt';
import { HeadstockArt, KeyLabel } from '../ui/HeadstockArt';
import { useWarmArt } from '../ui/art';

/* The tuner's strings as the guitar has them: the headstock with a peg button on each tuner key, as
   GuitarTuna and Fender Tune draw it, so the string to turn is the peg under your hand. */

/** `tuned`: held in tune since the tuner (re)started. */
export type Peg = { name: string; tuned: boolean; now: boolean; pinned: boolean };

const pegLabel = ({ name, tuned, now }: Peg) => `${name} ${tuned ? (now ? 'tuned, playing now' : 'tuned') : now ? 'tuning now' : 'not tuned yet'}`;

/** The letter's colour is the whole state: tint only for the string in hand (underlined, its post lit on the art), ok
    once in tune and from then on, plain label otherwise. All green means move on. Resting without a mic it greys to label2. */
function tone(p: Peg, dim: boolean) {
  if (dim) return 'text-label2';
  const hand = p.now ? ' underline decoration-2 underline-offset-4' : '';
  return (p.tuned ? 'text-ok' : p.now ? 'text-tint-text' : 'text-label') + hand;
}

/* The button is the tuner key itself (a clear 44px target over the art's key, so the hand finds the
   peg it turns) and its letter is set beside it in plain type, out on the panel instead of a chip on the wood. */
function PegButton({ p, side, desk, dim, onPin }: { p: Peg; side: KeySide; desk: boolean; dim: boolean; onPin: () => void }) {
  const button = (
    <button
      type="button"
      aria-label={pegLabel(p)}
      aria-pressed={p.pinned}
      onClick={onPin}
      className={`press hover-fill relative grid place-items-center rounded-full ${desk ? 'size-14' : 'size-11'}`}
    >
      <KeyLabel side={side} className={`font-bold transition-colors duration-(--dur-fast) ${desk ? 'text-title2' : 'text-body'} ${tone(p, dim)}`}>
        <span className="leading-none">
          {p.name.slice(0, -1)}
          <span className="text-[0.7em]">{p.name.at(-1)}</span>
        </span>
        {p.tuned && <Check className="fx-pop" size={desk ? 16 : 14} weight="bold" aria-hidden />}
        {p.pinned && <PushPin className="text-label2" size={desk ? 14 : 12} weight="fill" aria-hidden />}
      </KeyLabel>
    </button>
  );
  if (!desk) return button;
  return (
    // The hint opens on the side away from the letter, so hovering a key never covers what you aimed at.
    <KeyHint label={p.pinned ? 'Unpin' : `Pin ${p.name}`} side={side === 'left' ? 'right' : 'left'}>
      {button}
    </KeyHint>
  );
}

export function PegBoard({ pegs, layout, dim, desk, onPin }: { pegs: Peg[]; layout: Layout; dim: boolean; desk: boolean; onPin: (i: number) => void }) {
  const { view } = artFor(layout, desk);
  // The other guitar loads now, so the Headstock switch in settings swaps art instead of popping it in.
  useWarmArt(artFor(layout === '3+3' ? 'inline' : '3+3', desk).file);
  const board = (
    <HeadstockArt
      layout={layout}
      desk={desk}
      lit={pegs.findIndex((p) => p.now)}
      tone={pegs.some((p) => p.now && p.tuned) ? 'ok' : 'tint'}
      // Without a mic there's nothing to tune: the board rests and leaves the tab order.
      dim={dim}
      label="Strings, low to high"
      // Phone widths keep the pills clear of the tab bar at 844. The sideways electric's letters stand above its keys: the
      // top margin clears the stage card. Full 304px wide; the pills tuck 8px under it.
      className={desk ? '' : layout === '3+3' ? 'w-full max-w-40 compact-phone:max-w-38' : 'mt-7 -mb-2 compact-phone:mt-6 w-full max-w-76'}
      style={desk ? { width: `min(100cqw, ${(view.w / view.h).toFixed(4)} * 100cqh)` } : undefined}
      peg={(i, side) => {
        const p = pegs[i];
        return p && <PegButton p={p} side={side} desk={desk} dim={dim} onPin={() => onPin(i)} />;
      }}
    />
  );
  return desk ? <div className="grid size-full place-items-center [container-type:size]">{board}</div> : board;
}
