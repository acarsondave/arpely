import { useEffect, useState } from 'react';
import { Capo, CapoOff, CaretRight, GearSix, SlidersHorizontal } from '../ui/icons';
import { useInputLevel, useInputState, useMicLease } from '../audio/browser';
import { capoOf } from '../audio/tunings';
import { storageSentence } from '../store/db';
import { getPref } from '../store/prefs';
import { LiveMeter } from '../ui/feedback';
import { useDesktop } from '../ui/media';
import { Stepper } from '../ui/parts';
import { Popover } from '../ui/Popover';
import { Seg } from '../ui/Seg';
import { GUITARS, guitarKind } from './guitar';
import { MicIcon, micShort } from './mic';
import { prefStore } from './prefStore';
import { Link, navigate, ROUTES } from './router';
import { pill, SyncPill, UpdatePill } from './HeaderPills';

// App and PhoneShell take the update pill from here, with the rest of the header cluster.
export { UpdatePill };

/** Frets a capo can sit on for chord shapes; past the 12th the shapes repeat an octave up. */
const CAPO_MAX = 12;

const capoPref = prefStore('capo', 0, capoOf);
export const useCapo = (): number => capoPref.use();
export const setCapo = (fret: number): Promise<void> => capoPref.set(fret);

/** A neck with a clamp across it when a capo is on, a dashed line where it would go when there is none. */
const CapoGlyph = ({ size, on }: { size: number; on: boolean }) => (on ? <Capo size={size} aria-hidden /> : <CapoOff size={size} aria-hidden />);

function SetupPanel({ onClose }: { onClose: () => void }) {
  const fret = useCapo();
  const guitar = guitarKind.use();
  const desk = useDesktop();
  const state = useInputState();
  const level = useInputLevel();
  // A mic turned on here goes off again when the panel closes; one already on stays on.
  const lease = useMicLease();
  const [note, setNote] = useState<string | null>(null);
  const [deviceId, setDeviceId] = useState<string | undefined>();
  useEffect(() => {
    let current = true;
    getPref('inputDeviceId').then(
      (id) => current && setDeviceId(id),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, []);
  const live = state.status === 'live';
  const canStart = state.status === 'prompt' || state.status === 'off';
  const row = 'flex min-h-14 w-full items-center gap-3 px-4';
  const goSettings = () => {
    onClose();
    navigate(ROUTES.settings.path);
  };
  return (
    <div className="[&>*+*]:hair-t">
      <div className={row}>
        <span className="text-tint-text">
          <CapoGlyph size={24} on={fret > 0} />
        </span>
        <span className="flex-1 text-callout">Capo</span>
        <Stepper
          label="capo fret"
          value={fret}
          format={(v: number) => (v ? String(v) : <span className="text-label2">None</span>)}
          min={0}
          max={CAPO_MAX}
          fill={desk ? 'cell' : 'flat'}
          onChange={(v) =>
            void setCapo(v).then(
              () => setNote(null),
              (err: unknown) => setNote(storageSentence(err)),
            )
          }
        />
      </div>
      <div className={row}>
        <span className="text-callout">Guitar</span>
        <Seg
          label="Guitar"
          options={GUITARS}
          value={guitar}
          onChange={(v) => void guitarKind.set(v).then(() => setNote(null), (err: unknown) => setNote(storageSentence(err)))}
          // Sized by label, so "Acoustic" isn't squeezed into a third of the track.
          fit
          className="ml-auto w-56"
        />
      </div>
      <button
        type="button"
        onClick={() => (canStart ? void lease.start(deviceId) : goSettings())}
        className={`${row} hover-fill text-left`}
        aria-label={canStart ? 'Turn on microphone' : `Microphone: ${micShort(state)}. Open microphone settings`}
      >
        <MicIcon state={state} size={22} />
        <span className="min-w-0 flex-1 truncate text-callout">{canStart ? 'Turn on microphone' : micShort(state)}</span>
        {live && <LiveMeter level={level} bars={8} height={14} barWidth={4} kind="status" />}
        <CaretRight size={16} weight="bold" className="text-label3-graphic" aria-hidden />
      </button>
      <button type="button" onClick={goSettings} className={`${row} hover-fill text-callout text-tint-text`}>
        <GearSix size={22} aria-hidden />
        All settings
      </button>
      {note && (
        <p role="alert" className="px-4 py-3 text-footnote text-bad">
          {note}
        </p>
      )}
    </div>
  );
}

/** Quick Setup. With a capo on, the chip says so, because a forgotten capo silently breaks every chord check. */
function SetupChip() {
  const fret = useCapo();
  const desk = useDesktop();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  // Read before the menu opens, so it never shows Acoustic and then flips to a saved Electric.
  useEffect(() => void guitarKind.ready(), []);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={!!anchor}
        aria-label={fret ? `Setup. Capo on fret ${fret}` : 'Setup. No capo'}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
        className={`${pill} ${fret ? 'bg-cell2 pr-3 pl-2.5 text-tint-text' : 'w-11 text-label2'} ${anchor ? 'ring-2 ring-tint ring-inset' : ''}`}
      >
        {fret ? (
          <>
            <CapoGlyph size={20} on />
            <span className="text-subhead font-semibold whitespace-nowrap">
              Capo <span className="num">{fret}</span>
            </span>
          </>
        ) : (
          <SlidersHorizontal size={23} aria-hidden />
        )}
      </button>
      <Popover anchor={anchor} onClose={() => setAnchor(null)} label="Setup" align="end" width={desk ? 360 : 340} gap={6} edge={8} raised={desk ? 'desk' : 'phone'}>
        <SetupPanel onClose={() => setAnchor(null)} />
      </Popover>
    </>
  );
}

/** Today's header cluster: update (when there is one), setup and sync, and on phone the way to Settings. */
export function HeaderUtilities() {
  const desk = useDesktop();
  const fret = useCapo();
  return (
    <div className="flex items-center gap-1">
      <UpdatePill iconOnly={!desk && !!fret} />
      <SetupChip />
      <SyncPill />
      {!desk && (
        <Link to={ROUTES.settings.path} aria-label="Settings" className={`${pill} w-11 text-tint`}>
          <GearSix size={24} aria-hidden />
        </Link>
      )}
    </div>
  );
}
