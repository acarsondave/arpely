import { useId } from 'react';

/**
 * The Arpely mark: a lowercase a whose bowl is a soundhole, standing on a string. Brand-orange tile, white glyph, in both themes.
 * At 32 px and under it takes the small cut (heavier strokes, string closer) so the counter stays open.
 * `assemble` builds it once (the installed app's first open): the tile settles, the string draws left to right,
 * the a lands on it and plucks it. Reduced motion stops the animation, leaving the finished mark.
 * `broken` snaps the string under the a, both ends curling away: the crash screen's mark.
 * scripts/make-icons.mjs mirrors this geometry for the PWA icons; change both together.
 */
export function Logo({ size = 32, assemble = false, broken = false }: { size?: number; assemble?: boolean; broken?: boolean }) {
  const clip = useId();
  const small = size <= 32;
  const w = small ? 11.5 : 8.6;
  const y = 62 + w * (small ? 1.25 : 1.5);
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden className="shrink-0">
      <clipPath id={clip}><rect width="100" height="100" rx="28" /></clipPath>
      <rect width="100" height="100" rx="28" fill="var(--brand)" className={assemble ? 'mark-tile' : undefined} />
      <g clipPath={`url(#${clip})`} fill="none" stroke="var(--on-brand)" strokeLinecap="round">
        <g className={assemble ? 'mark-pluck' : undefined}>
          <path d={broken ? `M0 ${y}H34q7 0 9 7M100 ${y}H66q-7 0-9-6` : `M0 ${y}H100`} strokeWidth={small ? 6.5 : 5} opacity=".72" className={assemble ? 'mark-string' : undefined} />
        </g>
        <g strokeWidth={w} className={assemble ? 'mark-note' : undefined}>
          <circle cx="50" cy="44.5" r="17.5" />
          <path d="M67.5 27v35" />
        </g>
      </g>
    </svg>
  );
}
