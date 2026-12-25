import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Minus, Plus, WarningCircle, X, YoutubeLogo } from '../ui/icons';
import { Button } from '../ui/Button';
import { KeyHint } from '../ui/Kbd';
import { useDesktop, useFullNav } from '../ui/media';
import { DeskDialog } from '../ui/overlays';
import { Seg } from '../ui/Seg';
import { navigate, ROUTES } from '../app/router';
import { useShortcuts } from '../app/shortcuts';
import type { UserSong } from '../store/db';
import * as ed from './mine';
import { deleteSong, NewerEdit, Refused, saveSong } from './saveSong';
import { sameEdit } from './sameEdit';
import { alertBox, badBtn, DeleteZone, NewerEditNotice } from './EditorNotices';
import { Preview, SectionCard, StrumEditor, type Sel } from './EditorChart';
import { BarPanel } from './EditorBar';
import { songById } from '../plan/songs';
import { songPath } from './search';
import { TimingRow } from './TimingRow';

/*
 * The chart editor. On desktop: form | sections | live preview. The draft's
 * edits are the pure functions in mine.ts.
 */

const SIGS = [
  { value: '4', label: '4/4' },
  { value: '3', label: '3/4' },
  { value: '6', label: '6/8' },
] as const;
const inputCls = '-mx-2 h-12 min-w-0 flex-1 rounded-lg px-2 bg-transparent text-body text-label placeholder:text-label3 outline-none focus-visible:-outline-offset-2!';

function Field({ label, children }: { label: string; children: ReactNode }) {
  const desk = useDesktop();
  return (
    <label className="flex min-h-12 items-center gap-3 px-4">
      <span className={`shrink-0 text-subhead text-label2 ${desk ? 'w-19' : 'w-18'}`}>{label}</span>
      {children}
    </label>
  );
}

function Stepper({ value, label, onChange, min, max }: { value: number; label: string; onChange: (v: number) => void; min: number; max: number }) {
  const btn = 'press hover-fill grid size-11 place-items-center rounded-full text-tint-text disabled:text-label3';
  return (
    <span className="ml-auto flex items-center gap-1" role="group" aria-label={label}>
      <button type="button" aria-label={`Lower ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)} className={btn}>
        <Minus size={18} weight="bold" aria-hidden />
      </button>
      <span className="num min-w-10 text-center text-body font-semibold" aria-live="polite">
        {value}
      </span>
      <button type="button" aria-label={`Raise ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)} className={btn}>
        <Plus size={18} weight="bold" aria-hidden />
      </button>
    </span>
  );
}

/** What a draft started from: the song as it was then, and the edit of it that was. */
const startOf = (saved?: UserSong) => ({ draft: saved ? ed.settle(ed.draftOf(saved)) : ed.newDraft(), song: saved });

/** A song from the editor's route: a blank draft for `?new`, the stored or built-in song for `&edit`. */
export function EditorScreen({ saved, unread = false }: { saved?: UserSong; /** An edit this version can't read has synced in over the song: the draft stays, but nothing may replace that edit. */ unread?: boolean }) {
  const desk = useDesktop();
  const fullNav = useFullNav();
  const [start, setStart] = useState(() => startOf(saved));
  const [d, setD] = useState(start.draft);
  const [sel, setSel] = useState<Sel | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [failed, setError] = useState<string | null>(null);
  /** The edit being saved, so its own arrival in the saved list isn't taken for someone else's. */
  const [saving, setSaving] = useState<UserSong | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const set = (f: (x: ed.Draft) => ed.Draft) => setD(f);
  /** Opens another bar, or none; leaving a bar settles its chords. */
  const openBar = (to: Sel | null) => {
    setSel(to);
    set(ed.settle);
  };
  const dirty = JSON.stringify(ed.settle(d)) !== JSON.stringify(start.draft);
  // A built-in song put back to its original elsewhere reads 0: there is no newer edit to lose then.
  const newer = saved && !unread && ![start.song, saving].some((mine) => mine && sameEdit(saved, mine)) ? saved : null;
  const conflict = dirty && !!newer?.updatedAt;
  const takeNewer = (song: UserSong) => {
    const next = startOf(song);
    setStart(next);
    setD(next.draft);
    setSel(null);
  };
  // Nothing typed yet, so nothing to choose between: the editor just shows the newer edit.
  if (newer && !dirty) takeNewer(newer);
  // The notice goes once answered, so focus moves to the heading rather than being lost with its button.
  const choose = (pick: () => void) => {
    pick();
    setLeaving(null);
    setError(null);
    heading.current?.focus();
  };
  const issues = ed.problems(d);
  // Save stays off until there's a title and a bar; a bad link says why inline.
  const ready = Object.keys(issues).length === 0 && !unread && !conflict;
  const isNew = !saved;
  const builtIn = !!saved && !!songById(saved.id);
  const error = unread ? `Saving and ${builtIn ? 'restoring' : 'deleting'} are off. This song has an edit this version of Arpely can’t read.` : failed;
  // A built-in song nobody has edited (`editable` leaves it at 0) has nothing to go back to.
  const removable = !!saved && saved.updatedAt > 0 && !unread && !conflict;
  const back = saved ? songPath(saved.id) : ROUTES.songs.path;
  // A selection can outlive its bar (the section was deleted from its menu); it is then simply closed.
  const liveSel = sel && d.sections[sel.si]?.bars[sel.bi] ? sel : null;

  const leave = (to: string) => (dirty ? setLeaving(to) : navigate(to));
  const save = async () => {
    if (!ready || saving) return;
    if (saved && !dirty) return navigate(back, { replace: true });
    // Later than the edit it replaces even if that device's clock runs ahead, or sync would bring that edit back.
    const song = ed.finish(d, Math.max(Date.now(), (start.song?.updatedAt ?? 0) + 1));
    setSaving(song);
    try {
      await saveSong(song, start.song);
      navigate(songPath(song.id), { replace: true });
    } catch (e) {
      setSaving(null);
      // A refusal has already put the stored edit on screen, which says why.
      if (!(e instanceof Refused)) setError('The song couldn’t be saved on this device. Try again.');
    }
  };
  const remove = async () => {
    if (!saved) return false;
    try {
      await deleteSong(saved.id, start.song);
      navigate(builtIn ? back : ROUTES.songs.path, { replace: true });
      return true;
    } catch (e) {
      if (e instanceof NewerEdit) setError(`A newer edit of this song has just synced in. Check it before ${builtIn ? 'restoring' : 'deleting'}.`);
      else if (!(e instanceof Refused)) setError(builtIn ? 'The original couldn’t be restored. Try again.' : 'The song couldn’t be deleted. Try again.');
      return false;
    }
  };
  const addSection = () => set(ed.addSection);

  useShortcuts({ Escape: () => (leaving ? setLeaving(null) : leave(back)) }, { enabled: !liveSel || !desk });
  useEffect(() => {
    // ⌘S saves even from inside a field; ⇧S adds a section, but not while typing a name.
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void save();
      } else if (e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && e.key === 'S' && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault();
        addSection();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const saveLabel = isNew ? 'Add to my songs' : 'Save';
  const saveBtn = (
    <Button size={desk ? 'desk' : 'sm'} onClick={() => void save()} disabled={!ready} className="px-5">
      {saveLabel}
    </Button>
  );
  const showIssue = (k: 'link') => issues[k];

  const form = (
    <div className="flex flex-col gap-4">
      <div className="overflow-hidden rounded-card bg-cell [&>*+*]:border-t [&>*+*]:border-sep">
        <Field label="Title">
          <input aria-label="Song title" value={d.title} onChange={(e) => set((x) => ({ ...x, title: e.target.value }))} placeholder="Title" className={inputCls} />
        </Field>
        <Field label="Artist">
          <input aria-label="Artist" value={d.artist} onChange={(e) => set((x) => ({ ...x, artist: e.target.value }))} placeholder="Optional" className={inputCls} />
        </Field>
        <Field label="Capo">
          <Stepper value={d.capo} label="capo" min={ed.CAPO.min} max={ed.CAPO.max} onChange={(v) => set((x) => ed.setCapo(x, v))} />
        </Field>
        <Field label="Tempo">
          <Stepper value={d.bpm} label="bpm" min={ed.BPM.min} max={ed.BPM.max} onChange={(v) => set((x) => ed.setBpm(x, v))} />
        </Field>
        <Field label="Time">
          <Seg label="Time signature" tone="neutral" className="ml-auto w-40" options={SIGS} value={String(d.beatsPerBar) as '4' | '3' | '6'} onChange={(v) => set((x) => ed.setBeats(x, Number(v) as ed.Beats))} />
        </Field>
      </div>
      <section aria-label="Song strum" className="rounded-card bg-cell px-4 pt-1 pb-4">
        <StrumEditor d={d} strum={d.strum} onTap={(slot) => set((x) => ed.tapSongStroke(x, slot))} desk={desk} />
      </section>
      <div className="overflow-hidden rounded-card bg-cell [&>*+*]:border-t [&>*+*]:border-sep">
        <Field label="Recording">
          <span className="flex min-w-0 flex-1 items-center gap-4">
            <YoutubeLogo size={18} weight="fill" className="shrink-0 text-label3" aria-hidden />
            <input aria-label="YouTube link" aria-invalid={!!showIssue('link')} type="url" inputMode="url" value={d.link} onChange={(e) => set((x) => ({ ...x, link: e.target.value }))} placeholder="YouTube link" className={inputCls} />
          </span>
        </Field>
        <TimingRow saved={saved} leave={leave} desk={desk} />
      </div>
      {showIssue('link') && <Issue>{issues.link}</Issue>}
      {removable && desk && <DeleteZone key={JSON.stringify(start.song)} title={saved.title} builtIn={builtIn} onDelete={remove} desk />}
    </div>
  );

  const sections = (
    <div className="flex flex-col gap-3">
      {d.sections.map((_, si) => (
        <SectionCard key={si} d={d} si={si} sel={liveSel} setSel={openBar} set={set} desk={desk} />
      ))}
      <KeyHint label="Add a section" keys={['⇧', 'S']} className={desk ? 'self-start' : 'w-full'}>
        <Button kind="tonal" size={desk ? 'sm' : 'md'} onClick={addSection} className={desk ? '' : 'w-full'}>
          <Plus size={18} weight="bold" aria-hidden />
          Section
        </Button>
      </KeyHint>
      {removable && !desk && <DeleteZone key={JSON.stringify(start.song)} title={saved.title} builtIn={builtIn} onDelete={remove} desk={false} />}
    </div>
  );

  const close = (
    <button type="button" onClick={() => leave(back)} aria-label="Close" className="press grid size-11 shrink-0 place-items-center">
      <span className={`grid size-9 place-items-center rounded-full bg-cell2 text-label2 ${desk ? 'hover-fill' : ''}`}>
        <X size={18} weight="bold" aria-hidden />
      </span>
    </button>
  );
  const discardActions = (
    <>
      <Button kind="plain" size="desk" onClick={() => setLeaving(null)}>
        Keep editing
      </Button>
      <button type="button" onClick={() => leaving && navigate(leaving)} className={badBtn}>
        Discard
      </button>
    </>
  );

  return (
    <div className="flex h-full flex-col overflow-hidden bg-canvas pt-[env(safe-area-inset-top)] text-label">
      <header className={`flex shrink-0 items-center gap-2 ${desk ? 'h-16 border-b border-sep px-6' : 'h-14 px-2'}`}>
        {desk ? (
          <KeyHint label="Close" keys={['Esc']} side="bottom">
            {close}
          </KeyHint>
        ) : (
          close
        )}
        <div className="min-w-0 flex-1 leading-tight">
          <h1 ref={heading} tabIndex={-1} className={`truncate outline-none font-bold tracking-tight ${desk ? 'text-title2' : 'text-title3'}`}>{isNew ? 'New song' : 'Edit song'}</h1>
          {desk && saved && <div className="truncate text-footnote text-label2">{saved.title}</div>}
        </div>
        <div className="flex shrink-0 items-center pr-2">
          {desk ? (
            <KeyHint label={saveLabel} keys={['⌘', 'S']} side="bottom">
              {saveBtn}
            </KeyHint>
          ) : (
            saveBtn
          )}
        </div>
      </header>
      {error && (
        <p role="alert" className={`mx-4 mb-2 ${desk ? 'mt-2' : ''} px-4 py-3 text-subhead font-semibold text-bad ${alertBox}`}>
          {error}
        </p>
      )}
      {conflict && <NewerEditNotice desk={desk} onNewer={() => choose(() => takeNewer(newer))} onDraft={() => choose(() => setStart(startOf(newer)))} />}
      {desk ? (
        <div className="grid min-h-0 flex-1" style={{ gridTemplateColumns: `${fullNav ? 'clamp(300px, 22vw, 360px) ' : ''}minmax(0,1fr) clamp(340px, 32vw, 600px)` }}>
          {fullNav && <div className="thin-scroll min-h-0 overflow-y-auto overscroll-contain border-r border-sep p-5">{form}</div>}
          <div className="thin-scroll min-h-0 overflow-y-auto overscroll-contain p-5">
            {fullNav ? (
              sections
            ) : (
              <div className="flex flex-col gap-5">
                {form}
                {sections}
              </div>
            )}
          </div>
          <aside className="thin-scroll flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain border-l border-sep bg-canvas p-5" aria-label="Live preview">
            {liveSel && <BarPanel d={d} sel={liveSel} setSel={openBar} set={set} desk />}
            <Preview d={d} sel={liveSel} />
          </aside>
        </div>
      ) : (
        <>
          <div className={`${liveSel ? 'min-h-24' : 'min-h-0'} flex-1 overflow-y-auto overscroll-contain px-4`}>
            {leaving && (
              <div role="alert" className={`b3-in mb-3 flex flex-wrap items-center gap-2.5 p-3 pl-4 ${alertBox}`}>
                <WarningCircle size={20} weight="bold" className="text-bad" aria-hidden />
                <span className="min-w-0 flex-1 text-body font-semibold">Close without saving?</span>
                {discardActions}
              </div>
            )}
            <div className="flex flex-col gap-4 pb-6">
              {form}
              {sections}
            </div>
          </div>
          {liveSel && (
            <div className="flex min-h-0 flex-col">
              <BarPanel d={d} sel={liveSel} setSel={openBar} set={set} desk={false} />
            </div>
          )}
        </>
      )}
      {desk && (
        <DeskDialog
          open={!!leaving}
          onClose={() => setLeaving(null)}
          size="sm"
          title="Close without saving?"
          lead={<WarningCircle size={22} weight="bold" className="ml-3 text-bad" aria-hidden />}
          footer={discardActions}
        >
          <span className="sr-only">Close without saving?</span>
        </DeskDialog>
      )}
    </div>
  );
}

const Issue = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="-mt-2 px-4 text-footnote font-semibold text-bad">
    {children}
  </p>
);

