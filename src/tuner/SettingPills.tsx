import { memo } from 'react';
import { Capo, CaretUpDown } from '../ui/icons';
import type { Tuning } from '../audio/tunings';

const PILL = 'press h-11 min-w-0 items-center rounded-full bg-cell text-subhead font-semibold';
const CARET = <CaretUpDown size={16} className="shrink-0 text-label3-graphic" aria-hidden />;
const capoShort = (capo: string) => (capo === 'None' ? null : `Capo ${capo.replace('Fret ', '')}`);

type Props = { tuning: Tuning; refHz: number; capo: string; onOpen: () => void };

/** Phone settings: one row of pills under the guitar, each the value itself; a tap opens the tuning sheet.
    A compact phone has no room for the row: there, TuningPill joins the mode switch instead. */
export const SettingPills = memo(function SettingPills({ tuning, refHz, capo, onOpen }: Props) {
  const short = capoShort(capo);
  return (
    <div className="mt-5 flex flex-wrap items-center justify-center gap-2 short-phone:mt-4 compact-phone:hidden">
      <button type="button" onClick={onOpen} className={`${PILL} flex max-w-48 gap-1.5 px-4`} aria-label={`Tuning: ${tuning.name}`}>
        <span className="truncate">{tuning.name}</span>
        {CARET}
      </button>
      <button type="button" onClick={onOpen} className={`${PILL} num flex max-w-48 gap-1.5 px-4`} aria-label={`Reference pitch: A4 = ${refHz} Hz`}>
        {refHz} Hz
        {CARET}
      </button>
      {short && <span className="flex h-11 items-center px-2 text-subhead text-label2">{short}</span>}
    </div>
  );
});

/** Compact phones: one pill beside the mode switch, opening the same sheet. The tuning name leads; a capo
    (glyph and fret) and an A4 other than 440 follow only when set, as on the full row. */
export const TuningPill = memo(function TuningPill({ tuning, refHz, capo, onOpen }: Props) {
  const fret = capo === 'None' ? null : capo.replace('Fret ', '');
  return (
    <button
      type="button"
      onClick={onOpen}
      // Tighter than the row's pills ("Standard" fits whole at 320), and capped so the mode switch keeps the room
      // "Per string" needs there.
      className={`${PILL} hidden max-w-[calc(100%-var(--tuner-mode-min))] shrink-0 gap-0.5 px-2.5 compact-phone:flex`}
      aria-label={`Tuning: ${tuning.name}${fret ? `, capo on fret ${fret}` : ''}. Reference pitch: A4 = ${refHz} Hz`}
    >
      {/* The name keeps a floor, so a capo never truncates it to a bare ellipsis. */}
      <span className="min-w-10 truncate">{tuning.name}</span>
      {fret && (
        <span className="num flex shrink-0 items-center text-label2">
          <Capo size={16} aria-hidden />
          {fret}
        </span>
      )}
      {/* Never both beside the name: at 320 the pill can't hold name, capo and A4 at once (the label keeps A4). */}
      {refHz !== 440 && !fret && <span className="num shrink-0 text-label2">{refHz}</span>}
      {CARET}
    </button>
  );
});
