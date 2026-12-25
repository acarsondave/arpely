import type { CSSProperties, ReactNode } from 'react';
import { artFor, keySide, type Art, type HeadstockLayout as Layout, type KeySide, type Point } from './headstockArt';
import { MakersMark } from './MakersMark';
import { ThemedArt } from './ThemedArt';
import './headstock.css';

/* The rendered headstock (credited in docs/ASSETS.md) with something on each tuner key: the tuner's peg
   buttons, or onboarding's string letters. Shared so both screens draw the same guitar. */

const pct = (v: number, of: number) => `${(v / of) * 100}%`;

/* Measured from the key's centre past its knob (--reach, set by the board from the art), not from the hit area:
   the same gap to the knob on every key, whatever size the tuner or setup gives the target. */
const BEYOND: Record<KeySide, string> = {
  left: 'right-[calc(50%+var(--reach)+--spacing(1.5))] top-1/2 -translate-y-1/2 flex-row-reverse',
  right: 'left-[calc(50%+var(--reach)+--spacing(1.5))] top-1/2 -translate-y-1/2',
  top: 'bottom-[calc(50%+var(--reach)+--spacing(1))] left-1/2 -translate-x-1/2',
};

/** A string's letter set in plain type just past the end of its key, out on the panel, the way a printed
    chart labels a headstock: nothing sits on the wood. Its parent is the key's hit area. */
export function KeyLabel({ side, className = '', children }: { side: KeySide; className?: string; children: ReactNode }) {
  return <span data-label-outside className={`absolute flex items-center gap-0.5 leading-none whitespace-nowrap ${BEYOND[side]} ${className}`}>{children}</span>;
}
const FADE = { bottom: 'linear-gradient(to bottom, black 80%, transparent)', left: 'linear-gradient(to right, transparent, black 7%)' };

/** The lit string: from its post through the nut and on out of view, with a ring on the post it winds onto.
    The tuner lights the string in hand (tint, ok once in tune); onboarding the string it heard (ok). */
function Lit({ art, on, tone }: { art: Art; on: number; tone: 'tint' | 'ok' }) {
  const { x, y, w, h } = art.view;
  return (
    <svg viewBox={`${x} ${y} ${w} ${h}`} className="absolute inset-0 size-full" style={{ color: `var(--${tone})` }} aria-hidden>
      {art.posts.map((post: Point, i) => {
        const nut = art.nut[i] ?? post;
        const far = { x: nut.x + art.down.x * art.h, y: nut.y + art.down.y * art.h };
        const d = `M${post.x} ${post.y} L${nut.x} ${nut.y} L${far.x} ${far.y}`;
        return (
          <g key={i} className="peg-string" style={{ opacity: i === on ? 1 : 0 }} fill="none" strokeLinecap="round" strokeLinejoin="round">
            {/* A casing under the line, as a map draws a route: tint is warm like the dark acoustic's wood; lightness parts them. 7px: 9 read as a cable on a phone. */}
            <path d={d} className="hs-casing" strokeWidth={7} vectorEffect="non-scaling-stroke" />
            <circle cx={post.x} cy={post.y} r={15} className="hs-casing" strokeWidth={7} vectorEffect="non-scaling-stroke" />
            <path d={d} className="hs-glow" stroke="currentColor" strokeWidth={3} vectorEffect="non-scaling-stroke" />
            <circle cx={post.x} cy={post.y} r={15} className="hs-glow" stroke="currentColor" strokeWidth={3} vectorEffect="non-scaling-stroke" />
          </g>
        );
      })}
    </svg>
  );
}

/** The board at the art's aspect ratio; the caller sizes it (className/style) and draws each key's control. */
export function HeadstockArt({
  layout,
  desk,
  lit,
  tone,
  dim,
  label,
  className = '',
  style,
  peg,
}: {
  layout: Layout;
  desk: boolean;
  lit: number;
  tone: 'tint' | 'ok';
  dim: boolean;
  label: string;
  className?: string;
  style?: CSSProperties;
  peg: (i: number, side: KeySide) => ReactNode;
}) {
  const art = artFor(layout, desk);
  const { view } = art;
  const img = { width: pct(art.w, view.w), left: pct(-view.x, view.w), top: pct(-view.y, view.h) };
  return (
    // An inline-size container (a key's --reach scales in cqw); its parts arrive with the still, as one picture (arrival.css).
    <div inert={dim} data-art-group className={`relative mx-auto [container-type:inline-size] ${className}`} style={{ aspectRatio: `${view.w} / ${view.h}`, '--reach': `${((art.reach / view.w) * 100).toFixed(3)}cqw`, ...style } as CSSProperties}>
      <div className={`absolute inset-0 overflow-hidden transition-opacity duration-(--dur-base) ease-(--ease-out) ${dim ? 'opacity-50' : ''}`} style={{ maskImage: FADE[art.fade] }} aria-hidden>
        <ThemedArt file={art.file} className="absolute max-w-none" style={img} width={art.w} height={art.h} inGroup />
        <MakersMark art={art} />
        <Lit art={art} on={lit} tone={tone} />
      </div>
      <ol aria-label={label}>
        {art.keys.map((at, i) => (
          <li key={i} className="absolute flex -translate-1/2" style={{ left: pct(at.x - view.x, view.w), top: pct(at.y - view.y, view.h) }}>
            {peg(i, keySide(art.posts[i] ?? at, at))}
          </li>
        ))}
      </ol>
    </div>
  );
}
