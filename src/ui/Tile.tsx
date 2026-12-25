import type { ReactNode } from 'react';

type Lane = 'picking' | 'chords' | 'changes' | 'rhythm' | 'theory' | 'songs';
type TileHue = 'practice' | 'guitar' | 'audio' | 'rec' | 'offline' | 'ai' | 'new' | 'account';

type TileProps = { size?: number; children: ReactNode };

// Tile corners scale with the tile (size × 0.28), the iOS icon-tile proportion.
const box = (size: number) => ({ width: size, height: size, borderRadius: size * 0.28 });

/** Settings group tile: a solid system hue with a white glyph. */
export function Tile({ hue, size = 30, children }: TileProps & { hue: TileHue }) {
  return (
    <span className="grid shrink-0 place-items-center text-knob" style={{ ...box(size), background: `var(--tile-${hue})` }} aria-hidden>
      {children}
    </span>
  );
}

/** Lane tile: the lane hue lives here (and on lane tags) only, never on state. */
export function LaneTile({ lane, size = 30, children }: TileProps & { lane: Lane }) {
  const hue = `var(--lane-${lane})`;
  return (
    <span
      className="grid shrink-0 place-items-center"
      style={{ ...box(size), background: `color-mix(in oklab, ${hue} 20%, transparent)`, color: hue }}
      aria-hidden
    >
      {children}
    </span>
  );
}
