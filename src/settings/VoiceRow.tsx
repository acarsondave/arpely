/* The one row the coach's voices take in Settings, however many there are, and the list it opens. */
import { useState } from 'react';
import { useVoiceInUse, useVoiceStates, VOICES } from '../app/coachVoices';
import { CaretUpDown } from '../ui/icons';
import { useDesktop } from '../ui/media';
import { Sheet } from '../ui/overlays';
import { Popover } from '../ui/Popover';
import { VoicePicker } from './VoicePicker';
import { Saving, spoken } from './voiceParts';

/**
 * Under the Coached voice switch while it's on: the voice in use, or the one on its way with its progress, so a
 * save can be left running and still be seen. The list opens as a sheet on a phone and beside the row on desktop.
 */
export function VoiceRow() {
  const desk = useDesktop();
  const states = useVoiceStates();
  const inUse = useVoiceInUse();
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const saving = VOICES.find((v) => states[v.id]?.status === 'saving')?.id ?? null;
  // The voice last tapped, or already saving when Settings opened: its save can finish, or fail, on this row.
  const [asked, setAsked] = useState(saving);
  // Kept here too: a finished save can fail to store the choice after the list has closed.
  const [note, setNote] = useState<string | null>(null);
  const close = () => {
    setAnchor(null);
    // Anything already settled was shown in the list; only a save still running has news to come.
    if (!asked || states[asked]?.status !== 'saving') setAsked(saving);
  };
  const last = VOICES.find((v) => v.id === (asked ?? saving));
  const s = last && states[last.id];
  const list = <VoicePicker desk={desk} asked={asked} setAsked={setAsked} note={note} setNote={setNote} />;
  return (
    <>
      {/* No hairline above: the voice belongs to the switch, not to a setting of its own. */}
      <button type="button" aria-haspopup="dialog" aria-expanded={!!anchor} onClick={(e) => (anchor ? close() : setAnchor(e.currentTarget))} className="press hover-fill flex min-h-13 w-full items-center gap-3 px-4 shadow-none! focus-visible:-outline-offset-2!">
        <span className="w-7.5 shrink-0" aria-hidden />
        <span className="flex-1 text-left text-body">Voice</span>
        <span className="flex min-w-0 items-center gap-2 text-subhead text-label2">
          {last && s?.status === 'saving' ? (
            <>
              <span className="truncate">{`Saving ${last.name}`}</span>
              <Saving got={s.got} of={s.of} />
            </>
          ) : last && s?.status === 'error' ? (
            <span className="truncate text-bad-text">{`Couldn’t save ${last.name}`}</span>
          ) : (
            // Blank until the saved voices are read, so the app's voice doesn't flash before the chosen one.
            <span className="truncate">{VOICES.find((v) => v.id === inUse)?.name}</span>
          )}
        </span>
        <CaretUpDown size={16} weight="bold" className="-me-1 shrink-0 text-label3-graphic" aria-hidden />
      </button>
      {/* The open list says these itself: this page is inert behind the sheet. */}
      <p aria-live="polite" className="sr-only">
        {!anchor && asked ? spoken(last, s, inUse, false) : ''}
      </p>
      {!anchor && note && <p role="alert" className="px-4 py-2.5 text-footnote text-bad-text">{note}</p>}
      {desk ? (
        <Popover anchor={anchor} onClose={close} label="Coach voice" align="end" width={340} raised="desk">
          {list}
        </Popover>
      ) : (
        <Sheet open={!!anchor} onClose={close} title="Coach voice">
          {list}
        </Sheet>
      )}
    </>
  );
}
