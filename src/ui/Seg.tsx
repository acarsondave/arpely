import type { KeyboardEvent, ReactNode } from 'react';

type SegProps<T extends string> = {
  label: string;
  options: readonly { value: T; label: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  /** tint: the choice is "you / now"; neutral: a view switch, raised white/grey thumb. */
  tone?: 'tint' | 'neutral';
  className?: string;
  /** The setup-form size, where it's the form's lead choice. */
  big?: boolean;
  /** Segments take room by label length, for a long label beside short ones ("Every session"). */
  fit?: boolean;
};

const STEP: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/**
 * Segmented control: a radio group, since picking a segment changes a setting rather than showing a
 * panel. One Tab stop; the arrows (and Home/End) move and select, like native radios. Each button owns
 * the full 44px track height (the hit area); the pill is drawn inside it, and the fill change is the
 * press feedback, so the track never scales.
 */
export function Seg<T extends string>({ label, options, value, onChange, tone = 'tint', className = '', big, fit }: SegProps<T>) {
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = options.findIndex((o) => o.value === value);
    const last = options.length - 1;
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? last : e.key in STEP ? (at + (STEP[e.key] ?? 0) + options.length) % options.length : -1;
    const option = options[next];
    if (!option) return;
    e.preventDefault();
    onChange(option.value);
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className={`flex ${big ? 'h-13' : 'h-11'} shrink-0 rounded-full bg-cell2 px-0.5 ${className}`}>
      {options.map((o, i) => {
        const on = o.value === value;
        const thumb = tone === 'tint' ? 'bg-tint font-bold text-on-tint shadow-sm' : 'bg-seg-thumb font-bold text-label shadow-sm';
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on || (i === 0 && !options.some((x) => x.value === value)) ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={`flex h-full min-w-0 ${fit ? 'flex-auto' : 'flex-1'} p-1 px-0.5`}
          >
            <span
              className={`num flex h-full w-full items-center justify-center gap-2 whitespace-nowrap rounded-full px-2.5 ${big ? 'text-body' : `text-footnote narrow:text-subhead ${options.length > 2 ? 'tracking-tight narrow:tracking-normal' : ''}`} font-semibold transition-colors duration-(--dur-fast) ${on ? thumb : 'text-label'}`}
            >
              {o.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
