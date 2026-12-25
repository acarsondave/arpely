/* Practice video: the film switch, the camera preview, what the kept footage weighs, the keep
   rule, quality, the clips link and Delete all. */
import { useRef, useState } from 'react';
import { APP_PATHS } from '../app/paths';
import { qualityPref, schedulePref } from '../app/camera';
import { navigate } from '../app/router';
import { storageSentence } from '../store/db';
import { CameraPreview } from './CameraPreview';
import { FilmSchedule, MODE_LABEL } from './FilmSchedule';
import type { FilmSchedule as Schedule } from '../store/db';
import { mb, QualityRow, useFootage } from './videoParts';
import { Storage } from './Storage';
import { CAP_BYTES, KEEP_SITTINGS } from '../store/clipNames';
import { library, useLibrary } from '../store/library';
import { CaretRight, FilmStrip, Play, Trash, VideoCamera } from '../ui/icons';
import { InfoTip } from '../ui/InfoTip';
import { useDesktop } from '../ui/media';
import { Switch } from '../ui/Switch';
import { Tile } from '../ui/Tile';
import { Group, Row } from './rows';

/** The Settings list's value: Off, or when filming asks. */
export const filmLabel = (film: 'on' | 'off' | null, mode: Schedule['mode']) => (film === 'on' ? MODE_LABEL[mode] : 'Off');

export function Video() {
  const s = useLibrary();
  const desk = useDesktop();
  const f = useFootage(s.footageTakes);
  const [confirm, setConfirm] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [deleteNote, setDeleteNote] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const usage = useRef<HTMLElement>(null);
  const [deleting, setDeleting] = useState(false);
  const on = s.film === 'on';
  // The page is read with the library and the schedule, and stays unseen until both answer (a few ms): the
  // switch and the When to film card then paint in their stored shape, and nothing below them jumps.
  // Only the first read hides it: a later re-read (another tab's write) must not blank the page or drop focus.
  const scheduleKnown = schedulePref.useKnown();
  const [known, setKnown] = useState(false);
  if (!known && scheduleKnown && s.status !== 'loading') setKnown(true);
  const fail = (err: unknown) => setNote(storageSentence(err));
  // Quality's stored value couldn't be read; a Quality save that lands clears it.
  const qualityError = qualityPref.useReadError();
  const film = (v: boolean) => library.setFilm(v ? 'on' : 'off').then(() => setNote(null), fail);
  // Focus goes back to what opened the confirm, so a keyboard or screen reader user isn't dropped at the top.
  const cancel = () => {
    setConfirm(false);
    setDeleteNote(null);
    requestAnimationFrame(() => trigger.current?.focus());
  };
  const removeAll = () => {
    if (deleting) return;
    setDeleting(true);
    return library.removeAllClips().then(
      () => {
        setDeleting(false);
        setConfirm(false);
        setDeleteNote(null);
        // The button is gone with the videos; the usage card now reading 0 MB is the confirmation.
        requestAnimationFrame(() => usage.current?.focus());
      },
      (err: unknown) => {
        setDeleting(false);
        setDeleteNote(storageSentence(err));
      },
    );
  };
  const head = (
    <>
      <Group>
        <Row icon={<Tile hue="rec"><VideoCamera size={19} weight="fill" /></Tile>} title="Film my practice" after={<Switch on={on} label="Film my practice" onChange={(v) => void film(v)} />} />
      </Group>
      {(note ?? qualityError) && <p role="alert" className="mt-3 text-footnote text-bad">{note ?? storageSentence(qualityError)}</p>}
      {on && (
        <div className="mt-4 space-y-4">
          <CameraPreview desk={desk} />
          <FilmSchedule desk={desk} fail={fail} />
        </div>
      )}
    </>
  );
  const storage = (
    <div className="space-y-4">
      <Storage f={f} takes={s.footageTakes} desk={desk} ref={usage} />
      <Group>
        <Row icon={<Tile hue="rec"><FilmStrip size={19} weight="fill" /></Tile>} title="Keep" value={`Last ${KEEP_SITTINGS} sessions`} after={<InfoTip text={`Older videos go when a new session is filmed, or sooner past ${CAP_BYTES / 1e9} GB. Videos pinned in Footage stay.`} />} />
        <QualityRow fail={fail} />
        <Row icon={<Tile hue="rec"><Play size={19} weight="fill" /></Tile>} title="Technique clips" value={f.ready ? String(f.technique) : '–'} after={<CaretRight size={16} weight="bold" className="-me-1 shrink-0 text-label3-graphic" aria-hidden />} onClick={() => navigate(APP_PATHS.footage)} />
      </Group>
      {f.count > 0 && (
        <Group>
          {confirm ? (
            <div
              role="alertdialog"
              aria-label={`Delete all ${f.count} videos?`}
              onKeyDown={(e) => {
                if (e.key !== 'Escape') return;
                e.stopPropagation();
                cancel();
              }}
              className="fx-fade bg-bad-bg p-4"
            >
              <span className="block text-body font-semibold">Delete all {f.count} videos?</span>
              <span className="num mt-0.5 block text-footnote text-label2">{mb(f.bytes)}. Can’t be undone.</span>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" autoFocus onClick={cancel} className="press h-11 rounded-full bg-cell2 text-callout font-semibold">
                  Cancel
                </button>
                <button type="button" disabled={deleting} onClick={() => void removeAll()} className="press h-11 rounded-full bg-bad text-callout font-semibold text-on-bad disabled:opacity-50">
                  Delete
                </button>
              </div>
              {deleteNote && (
                <p role="alert" className="mt-3 text-footnote text-bad">
                  {deleteNote}
                </p>
              )}
            </div>
          ) : (
            <button ref={trigger} type="button" onClick={() => setConfirm(true)} className="press hover-fill flex min-h-13 w-full items-center gap-2 px-4 text-body font-semibold text-bad-text">
              <Trash size={19} weight="fill" aria-hidden />
              Delete all videos
            </button>
          )}
        </Group>
      )}
    </div>
  );
  // Desktop: the camera and schedule on the left, Storage and its rows in a column beside
  // them. With filming off the column keeps its width rather than stretching under the switch.
  const hold = known ? '' : 'invisible';
  if (desk)
    return (
      <div inert={!known} className={`grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(--spacing(80),--spacing(105))] ${hold}`}>
        <div className="min-w-0">{head}</div>
        {storage}
      </div>
    );
  return (
    <div inert={!known} className={hold}>
      {head}
      <div className="mt-4">{storage}</div>
    </div>
  );
}
