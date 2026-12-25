import { useState } from 'react';
import { flagOn } from '../app/flags';
import type { Page } from '../app/pages';
import { Imports } from '../imports/Imports';
import { NEW_RIFF, RIFF_EDIT, RIFF_PARAM, RiffDrill } from '../riffs/Drill';
import { RiffEditor } from '../riffs/Editor';
import { useMyRiffs } from '../riffs/mine';
import { SONG_TAB_PARAM, songTiming } from '../riffs/songTab';
import { CheckScreen } from './check/CheckScreen';
import { EditorScreen } from './EditorScreen';
import { MissingSong, SongLibrary } from './Library';
import { isDraft, isLesson } from '../plan/lessonChart';
import { toSong, useMySongs } from '../plan/savedSongs';
import { editable } from './mine';
import type { ChordName } from '../store/chords';
import type { SavedSong } from '../store/db';
import type { Song } from '../plan/songs';
import { songsView } from './search';
import { SongScreen } from './SongScreen';
import { TimingScreen } from './TimingScreen';
import { UnreadSong } from './Unread';

/** The chart editor. It never opens over an edit it can't read, but once open it keeps its draft when one syncs in. */
function Edit({ id, saved, unread }: { id: string; saved: SavedSong | undefined; unread: boolean }) {
  const [opened, setOpened] = useState(saved);
  const [deleting, setDeleting] = useState(false);
  if (saved && saved.updatedAt !== opened?.updatedAt) setOpened(saved);
  const song = saved ?? opened;
  if (!song) return unread ? <UnreadSong id={id} /> : <MissingSong />;
  // The chart editor writes whole bars and would drop what a lesson's song holds beyond them. Every answer is saved, so there is no draft to keep once the song is gone.
  // Deleted from this very screen, it stays up until the page has changed.
  if (isLesson(song)) return saved || unread || deleting ? <CheckScreen saved={song} unread={unread} onDeleting={setDeleting} /> : <MissingSong removed />;
  return <EditorScreen saved={song} unread={unread} />;
}

/** A song of the reader's own: nothing renders until the stored list is read, so a real song never flashes "missing". */
function Mine({ id, open }: { id: string; open: 'song' | 'timing' | 'edit' }) {
  const mine = useMySongs();
  if (mine.status === 'loading') return null;
  if (mine.status === 'failed') throw mine.error;
  const saved = mine.byId.get(id);
  const unread = mine.unread.has(id);
  if (open === 'edit') return <Edit key={id} id={id} saved={saved} unread={unread} />;
  if (!saved) return unread ? <UnreadSong id={id} /> : <MissingSong />;
  // Not looked over yet, so there is no song to open.
  if (isDraft(saved)) return <Edit key={id} id={id} saved={saved} unread={unread} />;
  const song = toSong(saved);
  return open === 'timing' ? <TimingScreen key={id} song={song} /> : <SongScreen key={id} song={song} />;
}

/** A built-in song, as last edited. The chart waits for the stored edits, so the original never flashes first. */
function BuiltIn({ song, open }: { song: Song<ChordName>; open: 'song' | 'timing' | 'edit' }) {
  const mine = useMySongs();
  if (mine.status === 'loading') return null;
  if (mine.status === 'failed') throw mine.error;
  const edited = mine.byId.get(song.id);
  if (open === 'edit') {
    // The original still plays; only saving over the edit it stands in for is stopped.
    const unread = mine.unread.has(song.id);
    return <Edit key={song.id} id={song.id} saved={unread ? undefined : (edited ?? editable(song))} unread={unread} />;
  }
  const shown: Song = edited ? toSong(edited) : song;
  return open === 'timing' ? <TimingScreen key={song.id} song={shown} /> : <SongScreen key={song.id} song={shown} />;
}

/** A riff's drill or editor: like Mine, nothing renders until the stored riffs are read. */
function Riff({ id, edit }: { id: string; edit: boolean }) {
  const mine = useMyRiffs();
  if (mine.status === 'loading') return null;
  if (mine.status === 'failed') throw mine.error;
  if (id === NEW_RIFF) return <RiffEditor key="new" />;
  const riff = mine.byId.get(id);
  if (!riff) return <MissingSong />;
  return edit ? <RiffEditor key={id} saved={riff} /> : <RiffDrill key={id} riff={riff} />;
}

/** A song's tab: the editor, named and timed from the song, once the song and any saved tab are known. */
function SongTabEditor({ id, riff, tap }: { id: string; riff: string; tap: boolean }) {
  const view = songsView(`?song=${encodeURIComponent(id)}`);
  const mine = useMySongs();
  const riffs = useMyRiffs();
  const edited = mine.byId.get(id);
  // An open tab keeps the song it was opened on when an edit syncs in that can't be read.
  const [held, setHeld] = useState(edited);
  if (edited && edited !== held) setHeld(edited);
  const unread = mine.unread.has(id);
  const known = edited ?? (unread ? held : undefined);
  const song = known ? toSong(known) : view.kind === 'song' ? view.song : undefined;
  if (mine.status === 'loading' || riffs.status === 'loading') return null;
  if (mine.status === 'failed') throw mine.error;
  if (riffs.status === 'failed') throw riffs.error;
  // A built-in song's chart shows the original by then, and so does its tab.
  if (!song && unread) return <UnreadSong id={id} />;
  const saved = riffs.byId.get(riff);
  if (!song || (riff !== NEW_RIFF && !saved)) return <MissingSong />;
  // Fixing a saved tab starts on its notes; a new one is most often pasted.
  return <RiffEditor saved={saved} start={tap || saved ? 'tap' : 'paste'} song={{ id: song.id, title: song.title, ...songTiming(song) }} />;
}

/** The Songs route: the library, a chart from `?song=<id>`, the editor, or a plain note when the id isn't known. */
export function songsPage(search: string): Page {
  // A chart owns the window: no tab bar on a phone, the icon rail on desktop.
  const own = { full: true, bare: true, immersive: true } as const;
  const params = new URLSearchParams(search);
  const forSong = params.get(SONG_TAB_PARAM);
  // A song's tab opens in the same editor as a riff, but ships with the Tab view.
  const riff = !forSong || flagOn('tabs') ? params.get(RIFF_PARAM) : null;
  // The riff editor keeps the Songs sidebar on desktop; the drill takes the rail.
  const editor = { full: true, bare: true } as const;
  if (riff && forSong) return { body: <SongTabEditor key={`${riff}-${forSong}`} id={forSong} riff={riff} tap={params.has('tap')} />, ...editor };
  if (riff) return { body: <Riff id={riff} edit={params.has(RIFF_EDIT)} />, ...(riff === NEW_RIFF || params.has(RIFF_EDIT) ? editor : own) };
  const view = songsView(search);
  if (view.kind === 'missing') return { body: <MissingSong /> };
  if (view.kind === 'new') return { body: <EditorScreen key="new" />, ...own };
  if (view.kind === 'mine') return { body: <Mine id={view.id} open={view.open} />, ...own };
  if (view.kind === 'imports') return flagOn('import') ? { title: 'Imports', body: <Imports dialog={view.dialog} />, full: true } : { body: <SongLibrary /> };
  if (view.kind === 'library') return { body: <SongLibrary /> };
  return { body: <BuiltIn song={view.song} open={view.kind} />, ...own };
}
