import { STARTER_CHORDS, taught } from '../plan/curriculum';
import { Ear } from '../ui/icons';

/** The starter chords as toggles: picked, or lit by the mic. */
export function ChordGrid({ on, heard, toggle, desk }: { on: ReadonlySet<string>; heard: ReadonlySet<string>; toggle: (c: string) => void; desk: boolean }) {
  // When nothing picked or heard is taught by a module, the picks can't place you (you start at Module 1):
  // they stay on but fade back. Only the fill fades: a 50%
  // label reads too faint on a control, so the label takes --on-tint-faded.
  const placed = [...on, ...heard].some(taught);
  // At title3, "Fmaj7" runs 3px past a quarter of a 320 phone; the one five-letter name steps down to body.
  return (
    <div role="group" aria-label="Chords you know" className={`grid ${desk ? 'grid-cols-7 gap-3' : 'grid-cols-4 gap-2.5'}`}>
      {STARTER_CHORDS.map((c) => {
        const h = heard.has(c);
        const o = on.has(c) || h;
        return (
          <button
            key={c}
            type="button"
            aria-pressed={o}
            onClick={() => toggle(c)}
            className={`press press-fill relative flex items-center justify-center rounded-2xl font-bold ${desk ? 'h-(--setup-chord-h) text-(length:--text-setup-chord)' : `h-14 text-title3 ${c.length > 4 ? 'max-narrow:text-body' : ''}`} ${h ? 'bg-ok-bg text-ok ring-2 ring-ok ring-inset' : o ? `${placed ? 'bg-tint text-on-tint' : 'bg-tint/50 text-on-tint-faded'} ${desk ? 'hover-bright' : ''}` : `bg-cell2 text-label ${desk ? 'hover-lift' : ''}`}`}
          >
            {c}
            {h && <Ear size={desk ? 16 : 14} weight="fill" className={`absolute ${desk ? 'top-2 right-2' : 'top-1.5 right-1.5'}`} aria-label="heard" />}
          </button>
        );
      })}
    </div>
  );
}
