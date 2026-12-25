import type { ReactNode } from 'react';

/** A keycap. Fixed width for single glyphs so a column of keys lines up. */
export function Kbd({ children, onTint = false }: { children: string; onTint?: boolean }) {
  return (
    <kbd
      className={`num inline-grid h-6 min-w-7 shrink-0 place-items-center rounded-md px-1.5 font-sans text-caption leading-none font-semibold ${onTint ? 'bg-on-tint/10 text-on-tint ring-1 ring-on-tint/25' : 'bg-cell2 text-label ring-1 ring-sep'}`}
    >
      {children}
    </kbd>
  );
}

type HintSide = 'top' | 'bottom' | 'left' | 'right' | 'top-end';

type KeyHintProps = { label?: string; keys?: string[]; side?: HintSide; className?: string; children: ReactNode };

/**
 * Names a control and its shortcut: on hover after a beat, at once on keyboard focus. The shortcut
 * lives here, never as permanent text on the control. Decorative for screen readers: the control
 * carries its own accessible name.
 */
export function KeyHint({ label, keys, side = 'top', className = '', children }: KeyHintProps) {
  return (
    <span className={`kh inline-flex ${className}`}>
      {children}
      <span aria-hidden className={`kh-tip kh-${side} pop flex h-8.5 items-center gap-2 rounded-tip pr-2 pl-3 text-footnote leading-none font-medium text-label ${keys?.length ? '' : 'pr-3'}`}>
        {label && <span>{label}</span>}
        {keys?.map((k) => <Kbd key={k}>{k}</Kbd>)}
      </span>
    </span>
  );
}
