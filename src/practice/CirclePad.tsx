import { useState } from 'react';
import { useShortcuts } from '../app/shortcuts';
import { LETTERS, NONE, spoken } from '../drills/circleQuiz';
import { KeyHint } from '../ui/Kbd';
import { useDesktop } from '../ui/media';

const SIGNS = [
  { sign: '♭', key: 'ArrowDown', cap: '↓', label: 'Flat' },
  { sign: '♯', key: 'ArrowUp', cap: '↑', label: 'Sharp' },
] as const;

/**
 * Where a note is named: its letter, with ♯ or ♭ pressed first, which every letter then wears. A list of the twelve
 * notes would give away what the drill asks: which letters have a note between them. E♯ can be pressed here too.
 */
export function CirclePad({ open, none, picked, right, onPick }: { /** A question is waiting. */ open: boolean; /** "None" is among the answers. */ none: boolean; picked?: string; right: boolean; onPick: (note: string) => void }) {
  const desk = useDesktop();
  const [sign, setSign] = useState<'' | '♯' | '♭'>('');
  const flip = (s: '♯' | '♭') => setSign((now) => (now === s ? '' : s));
  const pick = (note: string) => open && onPick(note);
  // The letters by name; Again keeps A for the result screen, where no question is open.
  const letters = Object.fromEntries(LETTERS.map((l) => [l.toLowerCase(), () => pick(l + sign)]));
  useShortcuts({ ...letters, ...Object.fromEntries(SIGNS.map((s) => [s.key, () => flip(s.sign)])), ...(none && { n: () => pick(NONE) }) }, { enabled: open });

  const box = `grid w-full place-items-center rounded-xl font-bold disabled:cursor-default ${desk ? 'h-18' : 'h-13 tiny-phone:h-11 sideways:h-11'}`;
  const type = desk ? 'text-title1' : 'text-title3';
  const plain = `press ${desk ? 'desk-hover-lift bg-canvas' : 'bg-cell'} text-label shadow-[inset_0_0_0_1px_var(--sep)]`;
  const look = (note: string) => (note !== picked ? plain : right ? 'fx-pop bg-ok text-canvas' : 'bg-bad-bg text-bad-text shadow-(--ring-bad)');
  const key = (note: string) => (
    <button key={note.charAt(0)} type="button" disabled={!open} aria-label={spoken(note)} onClick={() => pick(note)} className={`${box} ${type} ${look(note)}`}>
      {note}
    </button>
  );
  return (
    <div className={`grid w-full ${desk ? 'max-w-(--circle-tray-desk) grid-cols-10 gap-2' : 'grid-cols-5 gap-1.5'}`} role="group" aria-label="Answers">
      {LETTERS.map((l) => key(l + sign))}
      {SIGNS.map((s) => (
        <KeyHint key={s.sign} label={s.label} keys={[s.cap]}>
          <button type="button" disabled={!open} aria-label={s.label} aria-pressed={sign === s.sign} onClick={() => flip(s.sign)} className={`${box} ${type} press ${sign === s.sign ? 'bg-tint text-on-tint' : 'bg-cell2 text-label'}`}>
            {s.sign}
          </button>
        </KeyHint>
      ))}
      {/* Dimmed when it isn't an answer, so no key ever moves. */}
      <button type="button" disabled={!open || !none} onClick={() => pick(NONE)} className={`${box} ${look(NONE)} text-footnote ${none ? '' : 'opacity-40'}`}>
        {NONE}
      </button>
    </div>
  );
}
