import type { ReactNode } from 'react';

/**
 * Session progress.
 * The centre holds one actionable number; the ring is decorative. With `fit`, `size` is a maximum: in a flex column
 * the ring shrinks to the height its neighbours leave, never under 104.
 */
export function Ring({ size, stroke, value, color = 'var(--tint)', track = 'var(--cell2)', fit = false, children }: { size: number; stroke: number; value: number; color?: string; track?: string; fit?: boolean; children?: ReactNode }) {
  const r = (size - stroke) / 2; const c = 2 * Math.PI * r;
  const v = Math.min(1, Math.max(0, value)); // An overrun timer must not draw the arc round a second time.
  return (
    <div className={`relative grid place-items-center ${fit ? 'aspect-square min-h-26 [container-type:size]' : 'shrink-0'}`} style={fit ? { height: size } : { width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 size-full -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)} />
      </svg>
      <div className="relative">{children}</div>
    </div>
  );
}
