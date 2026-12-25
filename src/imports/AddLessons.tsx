import { useEffect, useRef, useState } from 'react';
import { useAccount } from '../account/session';
import { Link } from '../app/router';
import { addImports, nameImport, useImports } from '../plan/importList';
import { isLesson } from '../plan/lessonChart';
import { useMySongs } from '../plan/savedSongs';
import { editPath, songPath } from '../songs/search';
import { Button } from '../ui/Button';
import { ErrLine } from '../ui/ErrLine';
import { ClipboardText } from '../ui/icons';
import { useDesktop } from '../ui/media';
import { Field, Overlay } from '../ui/parts';
import { onPhone } from './device';
import { askNow } from './helper';
import { connected } from './link';
import { isPlaylist, linksIn, nameOf, videoIn } from './links';
import { haveOf } from './rows';

async function addAll(links: readonly string[]) {
  const videos = links.flatMap((l) => videoIn(l) ?? []);
  // One plain link, without the time or playlist it was copied with.
  const plain = videos.map((v) => `https://youtu.be/${v}`);
  const ids = await addImports(plain.map((link) => ({ link })));
  if (connected()) void askNow();
  // The names come after: the lessons are already safe, and a slow answer mustn't hold them up.
  ids.forEach((id, i) => {
    void nameOf(plain[i] ?? '')
      .then((video) => video && nameImport(id, video))
      .catch((err: unknown) => console.error('Imports: a lesson could not be named', err));
  });
}

const wrongIn = (text: string, links: readonly string[]) => {
  if (!text.trim()) return 'Paste a YouTube link first.';
  if (!links.length) return 'That is not a link. Copy it from YouTube with Share.';
  if (links.some(isPlaylist)) return 'That is a whole playlist. Open it and copy the lessons you want, one link each.';
  const other = links.find((l) => !videoIn(l));
  return other ? `Only YouTube videos can be imported. This one is something else: ${other.replace(/^https?:\/\//, '').slice(0, 40)}` : null;
};

/** One box for one link or many: pasting is the whole job, so there is nothing to choose first. */
export function AddLessons({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: () => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  const saving = useRef(false);
  const desk = useDesktop();
  const phone = onPhone();
  const signedIn = useAccount().status === 'signedin';
  const records = useImports();
  const mine = useMySongs();
  // The dialog focuses itself as it opens, so this runs after it. Not on a phone, where the keyboard would cover the sheet.
  useEffect(() => {
    if (open && desk) box.current?.focus();
  }, [open, desk]);

  const links = linksIn(text);
  const songs = [...mine.byId.values()].filter(isLesson);
  const had = links.flatMap((l) => haveOf(l, records ?? new Map(), songs) ?? []);
  const fresh = links.filter((l) => !haveOf(l, records ?? new Map(), songs));
  const [first] = had;

  const add = async () => {
    const wrong = wrongIn(text, links);
    if (wrong) return setError(wrong);
    if (!fresh.length || saving.current) return;
    saving.current = true;
    try {
      await addAll(fresh);
      setText('');
      onAdded();
    } catch (err) {
      console.error('Imports: the links could not be saved', err);
      setError('This browser could not save that. Your links are still in the box.');
    } finally {
      saving.current = false;
    }
  };
  const paste = () =>
    navigator.clipboard.readText().then(
      (t) => (setText(t), setError('')),
      () => setError('The browser did not allow that. Press and hold in the box to paste.'),
    );

  return (
    <Overlay
      open={open}
      onClose={onClose}
      title="Import a lesson"
      size="sm"
      footer={
        <Button className="w-full" disabled={had.length > 0 && !fresh.length} onClick={() => void add()}>
          {fresh.length > 1 ? `Import ${fresh.length} lessons` : !phone ? 'Import' : signedIn ? 'Send to my computer' : 'Save for later'}
        </Button>
      }
    >
      <div className="px-6 pt-1 pb-5">
        <Field label="YouTube link">
          <div className="relative">
            <textarea
              rows={3}
              value={text}
              ref={box}
              inputMode="url"
              spellCheck={false}
              aria-label="YouTube links"
              aria-invalid={!!error}
              onChange={(e) => (setText(e.target.value), setError(''))}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                // The cursor starts in here, where the app's own keys stand down.
                if (e.key === 'Escape') return onClose();
                if (e.key !== 'Enter' || e.shiftKey) return;
                e.preventDefault();
                void add();
              }}
              placeholder="One link or several"
              className="block w-full resize-none rounded-card bg-cell2 px-4 py-3 pr-26 text-body text-label placeholder:text-label3"
            />
            {!text && (
              <button type="button" onClick={() => void paste()} className="press absolute top-1.5 right-1.5 flex h-11 items-center gap-1.5 rounded-full px-3 text-subhead font-semibold text-tint-text">
                <ClipboardText size={18} aria-hidden />
                Paste
              </button>
            )}
          </div>
        </Field>
        {error && <ErrLine className="mt-3">{error}</ErrLine>}
        {first && (
          <p role="status" className="mt-3 px-1 text-subhead leading-snug">
            {links.length > 1 ? (
              `${had.length} of these ${had.length === 1 ? 'is' : 'are'} already in Arpely, so ${had.length === 1 ? 'it is' : 'they are'} left out.`
            ) : first.is === 'listed' ? (
              <>“{first.title}” is already in your list.</>
            ) : (
              <>
                You already have “{first.title}”.{' '}
                <Link to={first.is === 'song' ? songPath(first.id) : editPath(first.id)} className="inline-flex min-h-6 items-center font-semibold text-tint-text">
                  {first.is === 'song' ? 'Open it' : 'Check it'}
                </Link>
              </>
            )}
          </p>
        )}
        <p className="mt-3 px-1 text-subhead leading-snug text-label2">
          {phone ? `Your computer does the importing, and you can check the song here after.${signedIn ? '' : ' Sign in so your computer gets the link.'}` : 'Works best with lessons that show the chords on screen. It takes minutes, and you can leave while it works.'}
        </p>
        {!connected() && (
          <p className="mt-2 px-1 text-subhead leading-snug text-label2">
            {phone ? 'First time? Open Arpely on your computer too. It will ask you to install a free app.' : 'The first time, you also install a free app and connect an AI. There is a free one.'}
          </p>
        )}
      </div>
    </Overlay>
  );
}
