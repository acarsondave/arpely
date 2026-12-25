import type { ComponentPropsWithRef } from 'react';

type ButtonKind = 'primary' | 'tonal' | 'neutral' | 'plain' | 'line' | 'outline' | 'end';

const KIND: Record<ButtonKind, string> = {
  // Tint means "the primary action"; never success or error. Its glow is added in buttonClass, unless flat.
  primary: 'bg-tint text-on-tint hover-bright',
  // Neutral fill + dark tint text: a 15% tint wash was ~4:1 in light.
  // --tonal-bg lets a surface (a sheet) set its own fill; elsewhere cell2, read where the button sits.
  // The fill never changes: a press only scales, and desktop hover rings it.
  tonal: 'bg-[var(--tonal-bg,var(--cell2))] text-tint-text hover-lift',
  // A secondary action beside a primary one (Quick, Just this task): the icon carries the tint.
  neutral: 'bg-cell2 text-label hover-fill',
  plain: 'bg-cell text-tint-text card-edge hover-fill',
  // The riffs' secondary beside a primary on a cell card (Tap notes): plain text in a hairline, since a cell fill alone vanishes there.
  line: 'bg-cell text-label shadow-[inset_0_0_0_1px_var(--sep)] hover-fill',
  // Desktop's secondary beside a primary (Quick, Just this task): a cell pill held by a 1px ring (--outline-ring).
  outline: 'bg-cell text-tint-text shadow-[inset_0_0_0_1px_var(--outline-ring)] hover-lift',
  // Ending a session is destructive-ish but not an error: a bad wash, never a solid red.
  end: 'bg-end-wash text-end-label',
};

/**
 * `sm` is the desktop header's 48px, level with the 44px utility pills around it.
 * `desk` is 44px with subhead text (setup's actions and dialogs).
 */
const SIZE = { md: 'h-12.5 text-callout', sm: 'h-12 text-callout', desk: 'h-11 text-subhead' } as const;
type ButtonSize = keyof typeof SIZE;

/**
 * The button look for elements that must stay links (navigation), so they can't drift from Button.
 * `flat` drops the primary's glow: setup's buttons have none.
 */
export function buttonClass(kind: ButtonKind = 'primary', disabled = false, size: ButtonSize = 'md', flat = false) {
  const glow = kind === 'primary' && !flat ? 'shadow-md shadow-tint/25' : '';
  const look = disabled ? 'bg-(--cell2-flat) text-label3-graphic' : `press ${KIND[kind]} ${glow}`;
  // Icons never shrink: on a narrow phone the nowrap label overflowed and squeezed the Play icon to nothing.
  return `flex ${SIZE[size]} min-w-0 items-center justify-center gap-2 rounded-full px-5 font-semibold [&>svg]:shrink-0 ${look}`;
}

type ButtonProps = ComponentPropsWithRef<'button'> & { kind?: ButtonKind; size?: ButtonSize; flat?: boolean };

/**
 * The seven button looks (docs/DESIGN.md §5). A full pill; height and type come from SIZE. Disabled is a neutral
 * fill with label3 text in every kind, so it never reads as a muted primary. It takes the graphic
 * shade: WCAG 1.4.3 sets no contrast floor for inactive controls.
 */
export function Button({ kind = 'primary', size = 'md', flat = false, className = '', type = 'button', disabled, ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={`${buttonClass(kind, disabled, size, flat)} ${className}`}
      {...rest}
    />
  );
}
