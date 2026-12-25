import { useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { Clock, MagnifyingGlass, MusicNotes, PencilSimple, Plus, X, YoutubeLogo } from '../ui/icons';
import { EmptyState } from '../ui/EmptyState';
import { Button, buttonClass } from '../ui/Button';
import { Kbd, KeyHint } from '../ui/Kbd';
import { useDesktop } from '../ui/media';
import { flagOn } from '../app/flags';
import { Link, navigate, ROUTES } from '../app/router';
import { ImportButton, ImportsLine } from '../imports/ImportsLine';
import { useShortcuts } from '../app/shortcuts';
import { newRiffPath, RiffShelf, useShelf } from '../riffs/Shelf';
import type { Song } from '../plan/songs';
import { useMySongs } from '../plan/savedSongs';
import { editPath, hitIn, importsPath, MINE_PREFIX, newSongPath, searchSongs, songPath, songSeconds } from './search';
import { LessonNote, useToCheck } from './check/ToCheck';
import { ChordChips, sig } from './parts';
import { ChordShapes } from './ChordShapes';
import { fmt } from './timeline';
import { UnreadNote } from './Unread';

/*
 * The Songs tab: search over the built-in charts, one row per song, with a preview
 * beside the list on desktop. Riffs sit above the songs there. Songs written in the editor
 * list first (the picker's "Mine"). Every song opens in the editor, the built-in ones from their chart.
 */

const isMine = (s: Song) => s.id.startsWith(MINE_PREFIX);

function NewRiff({ desk }: { desk: boolean }) {
  const add = () => navigate(newRiffPath);
  useShortcuts({ r: add }, { enabled: desk });
  const btn = (
    <Button kind="tonal" size={desk ? 'desk' : 'md'} onClick={add} className={desk ? 'shrink-0' : 'flex-1'}>
      <Plus size={18} weight="bold" aria-hidden />
      New riff
    </Button>
  );
  return desk ? <KeyHint label="New riff" keys={['R']} side="bottom">{btn}</KeyHint> : btn;
}

function NewSong({ desk }: { desk: boolean }) {
  const add = () => navigate(newSongPath);
  useShortcuts({ n: add }, { enabled: desk });
  const btn = (
    <Button kind="tonal" size={desk ? 'desk' : 'md'} onClick={add} className={desk ? 'shrink-0' : 'flex-1'}>
      <Plus size={18} weight="bold" aria-hidden />
      New song
    </Button>
  );
  return desk ? (
    <KeyHint label="New song" keys={['N']} side="bottom">
      {btn}
    </KeyHint>
  ) : (
    btn
  );
}

const EditLink = ({ s }: { s: Song }) => (
  <Link to={editPath(s.id)} aria-label={`Edit ${s.title}`} className="press -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-tint-text">
    <PencilSimple size={20} aria-hidden />
  </Link>
);

/** The query's hit in a title, washed in tint. */
function Hit({ text, q }: { text: string; q: string }) {
  const at = hitIn(text, q);
  if (!at) return <>{text}</>;
  return (
    <>
      {text.slice(0, at[0])}
      <mark className="rounded-swatch bg-tint/20 text-inherit">{text.slice(at[0], at[1])}</mark>
      {text.slice(at[1])}
    </>
  );
}

function SearchField({ q, setQ, inputRef, onKeyDown, desk }: { q: string; setQ: (v: string) => void; inputRef: RefObject<HTMLInputElement | null>; onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void; desk: boolean }) {
  return (
    <label className="flex h-12 shrink-0 items-center gap-2 rounded-card bg-cell px-4 shadow-[inset_0_0_0_1px_var(--sep)] has-[input:focus-visible]:shadow-[inset_0_0_0_2px_var(--tint)]">
      <MagnifyingGlass size={18} weight="bold" className="shrink-0 text-label2" aria-hidden />
      <input
        ref={inputRef}
        type="search"
        aria-label="Search songs"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Songs and riffs"
        enterKeyHint="search"
        className="h-full min-w-0 flex-1 bg-transparent text-body text-label focus-visible:outline-hidden! placeholder:text-label3 [&::-webkit-search-cancel-button]:hidden"
      />
      {q ? (
        <button type="button" aria-label="Clear search" onClick={() => setQ('')} className="-mr-2 grid size-11 place-items-center text-label2">
          <X size={18} weight="bold" aria-hidden />
        </button>
      ) : (
        desk && <Kbd>/</Kbd>
      )}
    </label>
  );
}

function NoMatch({ q, riffs }: { q: string; riffs: ReturnType<typeof useShelf> }) {
  const read = riffs !== null && riffs !== 'failed';
  // A riff listed above is a find: "no songs" under it would read as nothing found.
  if (read && riffs.own.length + riffs.starters.length > 0) return null;
  return (
    <div className="flex h-16 items-center rounded-panel bg-cell px-4 text-callout text-label2" role="status">
      {read ? 'No songs, artists or riffs' : 'No songs or artists'} with “{q.trim()}”
    </div>
  );
}

function StillToCheck({ id }: { id: string }) {
  const n = useToCheck(id);
  return n > 0 && <span className="num block shrink-0 font-medium whitespace-nowrap text-tint-text">{n} to check</span>;
}

/** Phone row: a link straight into the chart. */
function SongRow({ s, q }: { s: Song; q: string }) {
  const row = (
    <Link to={songPath(s.id)} className={`press flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2 text-left ${isMine(s) ? '' : 'border-b border-sep/70 last:border-0'}`}>
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-cell2 text-label2" aria-hidden>
        <MusicNotes size={20} weight="bold" />
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="line-clamp-2 text-body font-semibold">
          <Hit text={s.title} q={q} />
        </span>
        <span className="line-clamp-2 text-footnote text-label2">{s.artist}</span>
        <span className="text-footnote"><StillToCheck id={s.id} /></span>
      </span>
      <ChordChips chords={s.chords} />
    </Link>
  );
  if (!isMine(s)) return row;
  return (
    <div className="flex items-center gap-1 border-b border-sep/70 last:border-0">
      {row}
      <EditLink s={s} />
    </div>
  );
}

function PhoneLibrary() {
  const [q, setQ] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const songs = searchSongs(useMySongs().songs, q);
  const riffs = useShelf(q);
  return (
    <div className="flex flex-col gap-5 pb-8">
      <div className="flex flex-col gap-3">
        <SearchField q={q} setQ={setQ} inputRef={input} desk={false} />
        <div className="flex gap-2.5"><NewSong desk={false} />{riffs && riffs !== 'failed' && <NewRiff desk={false} />}</div>
        {flagOn('import') && <ImportButton desk={false} />}
      </div>
      {flagOn('import') && <ImportsLine />}
      {riffs && <RiffShelf riffs={riffs} q={q} desk={false} />}
      <UnreadNote />
      <section aria-label="Songs">
        {/* The page title already says Songs; the heading only earns its place as a result count. */}
        {q.trim() && songs.length > 0 && (
          <h2 className="mb-1 text-headline font-bold">
            <span className="num">{songs.length}</span> {songs.length === 1 ? 'song' : 'songs'}
          </h2>
        )}
        {songs.length ? (
          <div className="rounded-panel bg-cell px-4">
            {songs.map((s) => (
              <SongRow key={s.id} s={s} q={q} />
            ))}
          </div>
        ) : (
          <NoMatch q={q} riffs={riffs} />
        )}
      </section>
    </div>
  );
}

/** Desktop preview: the shapes, feel and length, so a song is picked by what it asks of the hands. */
function Preview({ s }: { s: Song }) {
  return (
    <div className="flex h-full flex-col gap-4">
      <div className="leading-tight">
        <h2 className="text-title2 font-bold tracking-tight">{s.title}</h2>
        <div className="mt-0.5 text-callout text-label2">{s.artist}</div>
        <LessonNote id={s.id} />
      </div>
      <div className="num flex flex-wrap gap-1.5 text-subhead font-semibold">
        {[s.capo ? `Capo ${s.capo}` : 'No capo', `${Math.round(s.bpm)} bpm`, sig(s)].map((m) => (
          <span key={m} className="rounded-full bg-cell2 px-3 py-1">
            {m}
          </span>
        ))}
        <span className="flex items-center gap-1 rounded-full bg-cell2 px-3 py-1">
          <Clock size={15} weight="bold" aria-hidden />
          {fmt(songSeconds(s))}
        </span>
      </div>
      <ChordShapes chords={s.chords} />
      <div className="mt-auto flex justify-end gap-3">
        <Link to={editPath(s.id)} className={buttonClass('outline', false, 'desk')}>
          <PencilSimple size={18} aria-hidden />
          Edit
        </Link>
        <KeyHint label="Open chart" keys={['↵']} side="top-end">
          <Link to={songPath(s.id)} className={`${buttonClass('primary', false, 'desk')} min-w-36`}>
            Open chart
          </Link>
        </KeyHint>
      </div>
    </div>
  );
}

function DeskRow({ s, q, on, onPick, id }: { s: Song; q: string; on: boolean; onPick: () => void; id: string }) {
  return (
    <div
      id={id}
      role="option"
      aria-selected={on}
      onClick={onPick}
      onDoubleClick={() => navigate(songPath(s.id))}
      className={`on-art relative flex min-h-15 cursor-default items-center gap-3 rounded-xl px-3 ${on ? 'is-selected' : 'hover-fill'}`}
    >
      {on && <span aria-hidden className="absolute inset-y-2.5 left-0 w-0.75 rounded-full bg-tint" />}
      <div className="min-w-0 flex-1 leading-tight">
        <div className={`truncate text-body ${on ? 'font-semibold' : ''}`}>
          <Hit text={s.title} q={q} />
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 text-subhead text-label2">
          <span className="truncate">{s.artist || (isMine(s) ? 'Mine' : '')}</span>
          <StillToCheck id={s.id} />
          {s.youtubeId && <YoutubeLogo size={15} weight="fill" className="shrink-0 text-label3" aria-label="Recording linked" />}
        </div>
      </div>
      <ChordChips chords={s.chords} size="md" />
    </div>
  );
}

function DeskLibrary() {
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const base = useId();
  const songs = searchSongs(useMySongs().songs, q);
  const riffs = useShelf(q);
  // The highlight follows the search: when the picked song drops out of the results, the first match takes over.
  const sel = songs.find((s) => s.id === picked) ?? songs[0];
  const rowId = (s: Song) => `${base}-${s.id}`;

  const move = (by: number) => {
    if (!songs.length) return;
    const at = sel ? songs.indexOf(sel) : -1;
    const next = songs[Math.max(0, Math.min(songs.length - 1, at + by))];
    if (!next) return;
    setPicked(next.id);
    document.getElementById(rowId(next))?.scrollIntoView({ block: 'nearest' });
  };
  const open = () => sel && navigate(songPath(sel.id));

  useShortcuts({ ArrowDown: () => move(1), ArrowUp: () => move(-1), Enter: open, '/': () => input.current?.focus() });
  // Typing keeps the field; the arrows and Enter still drive the list, as in a picker.
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const run = e.key === 'ArrowDown' ? () => move(1) : e.key === 'ArrowUp' ? () => move(-1) : e.key === 'Enter' ? open : e.key === 'Escape' && q ? () => setQ('') : null;
    if (!run) return;
    e.preventDefault();
    run();
  };

  return (
    <div className="grid gap-6" style={{ gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 1fr)' }}>
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <SearchField q={q} setQ={setQ} inputRef={input} onKeyDown={onKeyDown} desk />
          </div>
          {flagOn('import') && <ImportButton desk />}
          <NewSong desk />
          {riffs && riffs !== 'failed' && <NewRiff desk />}
        </div>
        {flagOn('import') && <ImportsLine />}
        {riffs && <RiffShelf riffs={riffs} q={q} desk />}
        <UnreadNote />
        {songs.length ? (
          <div role="listbox" aria-label="Songs" aria-activedescendant={sel ? rowId(sel) : undefined} tabIndex={0} className="flex flex-col gap-0.5 rounded-xl focus-visible:outline-hidden! focus-visible:ring-2 focus-visible:ring-tint">
            {songs.map((s) => (
              <DeskRow key={s.id} id={rowId(s)} s={s} q={q} on={s.id === sel?.id} onPick={() => setPicked(s.id)} />
            ))}
          </div>
        ) : (
          <NoMatch q={q} riffs={riffs} />
        )}
      </div>
      {sel && (
        <section aria-label="Preview" className="sticky top-5 h-fit min-h-120 self-start rounded-panel bg-cell2/40 p-5">
          <Preview s={sel} />
        </section>
      )}
    </div>
  );
}

/** A `?song=` link to a chart the catalogue doesn't have: said plainly, with the way back. `removed`: it was open here a moment ago. */
export function MissingSong({ removed = false }: { removed?: boolean }): ReactNode {
  const imports = removed && flagOn('import');
  return (
    <EmptyState
      icon={<MusicNotes size={28} />}
      title={removed ? 'This one is not here any more' : 'This song isn’t in the library'}
      action={
        <Link to={imports ? importsPath() : ROUTES.songs.path} className={buttonClass()}>
          {imports ? 'Go to Imports' : 'Go to Songs'}
        </Link>
      }
    >
      {removed ? 'It was removed in another tab or on another device.' : 'The link may be old or mistyped.'}
    </EmptyState>
  );
}

export function SongLibrary() {
  return useDesktop() ? <DeskLibrary /> : <PhoneLibrary />;
}
