/**
 * iOS switch with a 44px hit area. On is tint: it is the reader's
 * choice, not a state colour. The knob slides on transform only, so it stays on the compositor.
 */
export function Switch({ on, label, onChange, disabled = false }: { on: boolean; label: string; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`-me-1.5 grid h-11 w-15.5 shrink-0 place-items-center ${disabled ? 'opacity-45' : ''}`}
    >
      <span
        aria-hidden
        className={`relative block h-7.75 w-12.75 rounded-full transition-colors duration-(--dur-base) ${on ? 'bg-tint' : 'bg-(--toggle-off)'}`}
      >
        <span
          className={`absolute top-0.5 left-0 size-6.75 rounded-full bg-knob shadow-[0_2px_6px_rgb(0_0_0/.25)] transition-transform duration-(--dur-base) ease-out ${on ? 'translate-x-5.5' : 'translate-x-0.5'}`}
        />
      </span>
    </button>
  );
}
