import { tuningSign } from '../app/guitarPitch';
import { useCapo } from '../app/utilities';
import { useTunerPrefs } from '../app/tunerPrefs';

/**
 * The guitar the drill listens for. A capo taken off, or a tuning tried once in the tuner and forgotten, makes every right note
 * wrong, so both are named wherever notes are judged. A tuning drills can't follow is named as the one they need instead.
 */
export function GuitarTag({ line, capoOnly, className = '' }: { /** A small line under the title, where a pill would squeeze it. */ line?: boolean; /** Where there is no room for a tuning too. */ capoOnly?: boolean; className?: string }) {
  const capo = useCapo();
  const { tuning } = useTunerPrefs();
  const tuned = capoOnly ? null : tuningSign(tuning);
  if (!tuned && capo === 0) return null;
  const said = [tuned, capo > 0 && `${tuned ? 'capo' : 'Capo'} on fret ${capo}`].filter(Boolean).join(', ');
  return (
    <span className={`text-footnote text-label2 ${line ? 'block' : 'flex h-8 shrink-0 items-center rounded-full bg-cell2 px-2.5 font-semibold'} ${className}`} role="img" aria-label={said}>
      {[tuned, capo > 0 && `Capo ${capo}`].filter(Boolean).join(' · ')}
    </span>
  );
}
