/* Capo: a neck you tap to clamp the capo on, then the shapes you play and what the drills hear. */
import { useRef, useState, type KeyboardEvent } from 'react';
import { useGuitarPitch } from '../app/guitarPitch';
import { useTunerPrefs } from '../app/tunerPrefs';
import { setCapo, useCapo } from '../app/utilities';
import { storageSentence } from '../store/db';
import { Guitar, Waveform } from '../ui/icons';
import { useDesktop } from '../ui/media';

export const capoLabel = (fret: number) => (fret ? `Fret ${fret}` : 'None');

const FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const up = (root: string, n: number) => FLAT[(FLAT.indexOf(root) + n) % 12];
const sounds = (shape: string, by: number) => {
  const minor = shape.endsWith('m');
  return `${up(minor ? shape.slice(0, -1) : shape, by)}${minor ? 'm' : ''}`;
};

/** A neck drawn sideways: tap a fret to clamp the capo there, the nut for none. */
function Neck({ fret, onPick, frets }: { fret: number; onPick: (f: number) => void; frets: number }) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  // A radio group is one tab stop: the arrows move the capo (and focus) along the neck, as native radios do.
  const STEP: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
  const keys = (e: KeyboardEvent) => {
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? frets : e.key in STEP ? (fret + (STEP[e.key] ?? 0) + frets + 1) % (frets + 1) : null;
    if (to === null) return;
    e.preventDefault();
    onPick(to);
    buttons.current[to]?.focus();
  };
  return (
    <div className="rounded-card bg-cell px-3 pt-4 pb-2 card-edge">
      <div role="radiogroup" aria-label="Capo fret" onKeyDown={keys} className="relative grid" style={{ gridTemplateColumns: `repeat(${frets + 1}, minmax(0,1fr))` }}>
        <div className="pointer-events-none absolute inset-x-0 top-3 flex h-19 flex-col justify-between" aria-hidden>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <span key={i} className={`block bg-label3/70 ${i < 3 ? 'h-px' : 'h-(--string-heavy)'}`} />
          ))}
        </div>
        {Array.from({ length: frets + 1 }, (_, f) => (
          <button
            key={f}
            ref={(el) => void (buttons.current[f] = el)}
            type="button"
            role="radio"
            aria-checked={f === fret}
            tabIndex={f === fret ? 0 : -1}
            aria-label={f === 0 ? 'No capo' : `Fret ${f}`}
            onClick={() => onPick(f)}
            className="press relative flex h-33 flex-col items-center"
          >
            <span className={`relative h-25 w-full ${f === 0 ? 'shadow-(--nut-edge)' : 'shadow-(--fret-edge)'}`}>
              {[3, 5, 7, 9].includes(f) && <span className="absolute top-10.5 left-1/2 size-2.5 -translate-x-1/2 rounded-full bg-label3/60" aria-hidden />}
              {f === fret && f > 0 && <span className="fx-land absolute top-1.5 right-1.25 h-22 w-3.5 origin-top rounded-full bg-tint shadow-(--shadow-capo)" aria-hidden />}
            </span>
            <span className={`num mt-1.5 grid size-8 place-items-center rounded-full text-footnote font-semibold ${f === fret ? 'bg-tint text-on-tint' : 'text-label2'}`}>{f === 0 ? '○' : f}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function Capo() {
  const desk = useDesktop();
  const fret = useCapo();
  const { up: by } = useGuitarPitch();
  const { tuning } = useTunerPrefs();
  const [note, setNote] = useState<string | null>(null);
  const shapes = desk ? ['G', 'C', 'D', 'E', 'A', 'Em', 'Am'] : ['G', 'C', 'D', 'E'];
  const pick = (f: number) =>
    setCapo(f).then(
      () => setNote(null),
      (err: unknown) => setNote(storageSentence(err, 'The capo')),
    );
  return (
    <>
      {/* A capo past the drawn neck still shows its fret, so the neck grows to reach it. */}
      <Neck fret={fret} onPick={(f) => void pick(f)} frets={Math.max(desk ? 9 : 6, fret)} />
      {note && <p role="alert" className="mt-3 text-footnote text-bad">{note}</p>}
      {fret > 0 && (
        <div className="fx-fade mt-4 rounded-card bg-cell p-4 card-edge" role="group" aria-label="Shapes and the chords they sound as">
          <div className="grid items-center gap-x-2 gap-y-2 text-center" style={{ gridTemplateColumns: `auto repeat(${shapes.length}, minmax(0,1fr))` }}>
            <Guitar size={20} weight="fill" className="text-label2" role="img" aria-label="You play" />
            {shapes.map((c) => (
              <span key={c} className="rounded-lg bg-cell2 py-1.5 text-callout font-bold">{c}</span>
            ))}
            <Waveform size={20} weight="bold" className="text-tint-text" role="img" aria-label="Drills hear" />
            {shapes.map((c) => (
              <span key={c} className="py-1.5 text-callout font-bold text-tint-text">{sounds(c, by)}</span>
            ))}
          </div>
          {by !== fret && <p className="mt-3 text-center text-footnote text-label2">{tuning.name}</p>}
        </div>
      )}
    </>
  );
}

export const CAPO_TIP = 'Set this whenever you clamp a capo on. The drills listen for the pitch the capo makes, so a wrong fret means nothing is heard.';
