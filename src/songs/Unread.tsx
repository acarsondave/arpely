import { WarningCircle } from '../ui/icons';
import { buttonClass } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Link, ROUTES } from '../app/router';
import { useMySongs } from '../plan/savedSongs';
import { songById } from '../plan/songs';
import { songPath } from './search';

/* What the Songs tab says when saved songs are on this device but can't be read. */

/** The songs by name, the reader's own first and as titled and a built-in one as the edit it is. Up to three; more than that is two and a count. */
function named(unread: ReadonlyMap<string, string>) {
  const own = [...unread].sort(([a], [b]) => Number(!!songById(a)) - Number(!!songById(b)));
  const names = own.flatMap(([id, title]) => {
    const original = songById(id)?.title;
    return original ? [`your edit of “${original}”`] : title ? [`“${title}”`] : [];
  });
  if (!names.length) return unread.size === 1 ? '1 saved song' : `${unread.size} saved songs`;
  const shown = names.slice(0, unread.size > 3 ? 2 : 3);
  const rest = unread.size - shown.length;
  const all = new Intl.ListFormat('en-GB').format(rest ? [...shown, `${rest} more`] : shown);
  return all.charAt(0).toUpperCase() + all.slice(1);
}

/** Above the library's list, which then holds less than what was saved. */
export function UnreadNote() {
  const { status, unread } = useMySongs();
  if (status !== 'failed' && !unread.size) return null;
  const what = status === 'failed' ? 'Your saved songs' : named(unread);
  return <p role="status" className="text-balance wrap-anywhere rounded-panel bg-cell px-4 py-3 text-callout text-label2">{what} can’t be read.{unread.size ? ' Nothing was deleted.' : ''}</p>;
}

/** Under a built-in song's title while the original stands in for an edit, in Today's words (TaskPicture). */
export function OriginalNote({ id }: { id: string }) {
  if (!useMySongs().unread.has(id)) return null;
  return <p role="status" className="text-footnote text-balance text-label2">The original. Your edit can’t be read.</p>;
}

/** In the editor's place: saving from there would write over a song a newer version may still read. */
export function UnreadSong({ id }: { id: string }) {
  const builtIn = !!songById(id);
  return (
    <EmptyState
      icon={<WarningCircle size={28} />}
      title={builtIn ? 'Your edit can’t be read' : 'This song can’t be read'}
      action={
        <Link to={builtIn ? songPath(id) : ROUTES.songs.path} className={buttonClass()}>
          {builtIn ? 'Open the original' : 'Go to Songs'}
        </Link>
      }
    >
      It may come from a newer version of Arpely. It’s still saved.
    </EmptyState>
  );
}
