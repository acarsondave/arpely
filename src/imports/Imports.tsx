import { useEffect, useRef, useState, type ReactNode } from 'react';
import { libraryOwner } from '../account/deviceOwner';
import { useAccount } from '../account/session';
import { backOr, cameFrom, Link, navigate } from '../app/router';
import { orderImports, removeImport, useImports, useUnreadImports } from '../plan/importList';
import { isDraft } from '../plan/lessonChart';
import { useMySongs } from '../plan/savedSongs';
import { importsPath, type ImportsDialog } from '../songs/search';
import { APP_PATHS } from '../app/paths';
import { Button, buttonClass } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { ErrLine } from '../ui/ErrLine';
import { CaretLeft, DeviceMobile, GearSix, MonitorDown, MusicNotes, Pause, Plus } from '../ui/icons';
import { InfoTip } from '../ui/InfoTip';
import { useDesktop } from '../ui/media';
import { PaneHeader, ReadingWidth } from '../ui/panes';
import { askedClaude, setHold, tryAi } from './actions';
import { AddLessons } from './AddLessons';
import { browserName, onPhone, OPEN_HELPER } from './device';
import { askNow, connect, isSetUp, useHelper, watch } from './helper';
import { ImportSettings } from './ImportSettings';
import { connected, HelperSaid, known, NoHelper } from './link';
import { focusRow, followRow, NeedsYou, Plain, Queued, Removed, Running, ToCheck, type Acts } from './Rows';
import { rowsOf, titleOf, type Place, type Row } from './rows';
import { ChangeAi, Setup } from './Setup';
import { ASK_CLAUDE, heldBy, troubleOf, type Fix, type Trouble } from './words';

/** The rows of this device's list, with what the helper says of them. Null until the list and the songs are read. */
export function useRows(): Row[] | null {
  const records = useImports();
  const mine = useMySongs();
  const helper = useHelper();
  if (!records || mine.status === 'loading') return null;
  const { computer, before = [] } = known();
  return rowsOf(records, [...mine.byId.values()].filter(isDraft), helper.said, { can: isSetUp(helper), mine: computer ? [computer, ...before] : before });
}

/** Set on a dialog's address, so closing it goes back to what was under it. */
const OVER_LIST = 'overImports';
export const OVER_SONGS = 'overSongs';
const openDialog = (dialog: ImportsDialog) => navigate(importsPath(dialog), { state: { [OVER_LIST]: true } });
/** From one dialog to the next: Back still leads to where the first was opened. */
const switchTo = (dialog: ImportsDialog) => navigate(importsPath(dialog), { replace: true, state: { [OVER_LIST]: cameFrom(OVER_LIST) } });
const toList = () => backOr(OVER_LIST, importsPath());
const close = () => (cameFrom(OVER_SONGS) ? backOr(OVER_SONGS) : toList());

const OPENS_MS = 20_000;
/** The helper is opened by its own address, and a browser never says whether anything came of that. */
function useOpening() {
  const { reach } = useHelper();
  const [state, setState] = useState<'no' | 'opening' | 'missing'>('no');
  if (reach === 'ready' && state !== 'no') setState('no');
  useEffect(() => {
    if (state !== 'opening') return;
    const t = setTimeout(() => setState('missing'), OPENS_MS);
    return () => clearTimeout(t);
  }, [state]);
  const open = () => {
    setState('opening');
    location.href = OPEN_HELPER;
  };
  return { state, open };
}

function Banner({ trouble, onFix }: { trouble: Trouble; onFix: (fix: Fix) => void }) {
  const desk = useDesktop();
  const { action, text, tip, tone, done } = trouble;
  const button = action && <Button size="desk" kind="plain" className="shrink-0" onClick={() => onFix(action.fix)}>{action.label}</Button>;
  // Nothing is wrong when it is paused or getting its parts, so it doesn't wear a warning.
  if (tone === 'calm') {
    return (
      // Not read out while it counts: every megabyte would be.
      <div role={done === undefined ? 'status' : undefined} className="mb-5 rounded-panel bg-cell py-2 pr-2 pl-4 card-edge">
        <div className="flex min-h-11 items-center gap-2 text-subhead leading-snug font-medium">
          <span className="num flex-1">{text}</span>
          {tip && <InfoTip text={tip} />}
          {button}
        </div>
        {done !== undefined && (
          <span className="mt-1 mr-2 mb-2 block h-1.5 overflow-hidden rounded-full bg-cell2" aria-hidden>
            <span className="block h-full origin-left rounded-full bg-tint" style={{ transform: `scaleX(${Math.min(1, done)})` }} />
          </span>
        )}
      </div>
    );
  }
  // On a phone the button goes under the words: beside them it squeezes the message into a column.
  return (
    <ErrLine tone={tone} tip={tip} className="mb-5" action={desk && button}>
      {text}
      {!desk && button && <span className="mt-2 mb-1 flex">{button}</span>}
    </ErrLine>
  );
}

/** With a Claude plan, Claude has to be the one that starts, so the lessons wait for a sentence from the person. */
function AskClaude({ asked, tell }: { asked: boolean; tell: Acts['tell'] }) {
  const [refused, setRefused] = useState(false);
  const ask = () => {
    navigator.clipboard.writeText(ASK_CLAUDE).then(() => setRefused(false), () => setRefused(true));
    tell(askedClaude);
  };
  return (
    <section className="mb-5 rounded-panel bg-cell p-4 card-edge">
      <h2 className="text-body font-semibold">{asked ? 'Waiting for Claude to start' : 'Now ask Claude'}</h2>
      <p className="mt-1 text-subhead leading-snug text-label2">
        {asked ? 'Send it these words if you have not yet. This goes away when it starts reading.' : 'Everything on this computer is done. Open Claude and send it these words. One message covers every waiting lesson.'}
      </p>
      <q className="mt-3 block text-callout font-semibold">{ASK_CLAUDE}</q>
      <Button size="desk" kind={asked ? 'tonal' : 'primary'} className="mt-3" onClick={ask}>{asked ? 'Copy again' : 'Copy the words'}</Button>
      {refused && <p role="alert" className="mt-2.5 text-footnote text-label2">This browser did not allow copying. Type the words into Claude yourself.</p>}
    </section>
  );
}

function Group({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="mb-7">
      <div className="mb-2 flex min-h-11 flex-wrap items-center justify-between gap-2 px-1">
        <h2 className="text-title3 font-semibold">{title}</h2>
        {action}
      </div>
      <ul className="grid gap-2.5">{children}</ul>
    </section>
  );
}

/** `me`: whose lesson it was. The way back is not offered to whoever signs in next. */
type Gone = { row: Row; index: number; me: string; back: () => Promise<string | null> };

const LATE_MS = 3000;
/** Every lesson on its way to being a song, what needs a person first. `dialog` is the one its address opens. */
export function Imports({ dialog }: { dialog: ImportsDialog | null }) {
  const desk = useDesktop();
  const phone = onPhone();
  const helper = useHelper();
  const account = useAccount();
  const listed = useRows();
  const opening = useOpening();
  const unread = useUnreadImports();
  const [removed, setGone] = useState<Gone | null>(null);
  const gone = removed?.me === libraryOwner().me ? removed : null;
  const [note, setNote] = useState('');
  const [said, setSaid] = useState('');
  const undoing = useRef(false);
  useEffect(watch, []);
  // The Songs page this was opened from may have been scrolled, and it is the same page to the shell.
  // In braces: newer browsers answer a scroll with a promise, which React would take for the effect's clean-up.
  useEffect(() => {
    document.querySelector('main')?.scrollTo(0, 0);
  }, []);
  // The address of a dialog that needs the helper, opened where there never was one, or can't be.
  const early = (phone || !connected()) && (dialog === 'ai' || dialog === 'settings');
  useEffect(() => {
    if (early) (phone ? toList : () => switchTo('setup'))();
  }, [early, phone]);
  /** The row whose button was pressed: what the helper makes of it can take the row to another group, and the button away. */
  const following = useRef<string | null>(null);
  /** Since when that row is not in the list. */
  const missing = useRef(0);
  useEffect(() => {
    // One that comes back this late was put back by something else.
    if (missing.current && Date.now() - missing.current > LATE_MS) following.current = null;
    const at = following.current && followRow(following.current);
    if (at !== 'missing') missing.current = 0;
    else if (!missing.current) missing.current = Date.now();
    if (at === 'left') following.current = null;
  });
  // Whoever does anything else meanwhile has moved on, and the page must not jump back to that row.
  useEffect(() => {
    const stop = (e: Event) => {
      if (!(e instanceof KeyboardEvent && ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key))) following.current = null;
    };
    const on = ['pointerdown', 'keydown', 'wheel'] as const;
    on.forEach((e) => document.addEventListener(e, stop, { capture: true, passive: true }));
    return () => on.forEach((e) => document.removeEventListener(e, stop, { capture: true }));
  }, []);

  const failed = (words: string) => (err: unknown) => {
    console.error('Imports:', words, err);
    setNote(words);
  };
  const follow = (id: string | null) => {
    following.current = id;
    missing.current = 0;
  };
  const tell: Acts['tell'] = (run, row) => {
    setNote('');
    follow(row?.id ?? null);
    run().catch((err: unknown) => {
      if (!(err instanceof HelperSaid || err instanceof NoHelper)) throw err;
      failed('The helper did not answer, so nothing was changed. Try again.')(err);
    });
  };
  const rows = listed ?? [];
  const drop = (row: Row) => {
    const index = rows.filter((r) => r.at === row.at).findIndex((r) => r.id === row.id);
    setNote('');
    const { me } = libraryOwner();
    removeImport(row.id).then((back) => {
      if (!back) return;
      setGone({ row, index, me, back });
      // With its name, or a second one in a row would be the same words and not be read out.
      setSaid(`${row.at === 'now' ? 'Import stopped' : 'Lesson removed'}: ${titleOf(row)}`);
      if (connected()) void askNow();
    }, failed('This browser could not save that, so the lesson is still here.'));
  };
  const undo = () => {
    if (!gone || undoing.current) return;
    undoing.current = true;
    setNote('');
    gone
      .back()
      .then((id) => {
        setGone(null);
        if (!id) return;
        const again = id !== gone.row.id;
        setSaid(again ? '' : 'Lesson put back');
        if (again) setNote('You already have this lesson, so that one stays.');
        requestAnimationFrame(() => {
          focusRow(id);
          // The helper may put it in another group than the one it left.
          follow(id);
        });
        if (connected()) void askNow();
      }, failed('This browser could not put it back. Try again.'))
      .finally(() => (undoing.current = false));
  };
  const acts: Acts = { tell, drop, addAnother: () => openDialog('add') };

  const at = (place: Place) => rows.filter((r) => r.at === place);
  /** A group's rows, with the Undo in the gap a removed one left. Null when there is nothing to show. */
  const shown = (place: Place, draw: (row: Row, i: number, all: Row[]) => ReactNode, of = at(place)): ReactNode[] | null => {
    const drawn = of.map(draw);
    if (gone?.row.at === place && !rows.some((r) => r.id === gone.row.id)) drawn.splice(gone.index, 0, <Removed key={`${gone.row.id}-gone`} row={gone.row} undo={undo} />);
    return drawn.length ? drawn : null;
  };
  const line = at('next');
  const move = (from: number) => (to: 'first' | -1 | 1) => {
    const ids = line.map((r) => r.id);
    const [id] = ids.splice(from, 1);
    if (!id) return;
    ids.splice(to === 'first' ? 0 : from + to, 0, id);
    orderImports(ids).then(() => connected() && void askNow(), failed('This browser could not save the new order.'));
  };

  const { reach } = helper;
  const state = helper.said?.state;
  const held = heldBy(helper);
  const trouble = !phone && connected() ? troubleOf(helper, opening.state === 'missing') : null;
  const fix = (f: Fix) => {
    if (f === 'open') opening.open();
    else if (f === 'get') openDialog('setup');
    else if (f === 'connect') void connect(browserName());
    else if (f === 'reload') location.reload();
    else if (f === 'ai-change' || f === 'ai-signin') openDialog('ai');
    else if (f === 'ai-try') tell(tryAi);
    else if (f === 'check') tell(reach === 'ready' ? () => setHold('try-now') : askNow);
    else tell(() => setHold(f));
  };

  const busy = at('now').length > 0;
  const signedOut = phone && account.status === 'signedout';
  const pause = busy || line.length > 0 ? reach === 'ready' && !state?.hold && (
    <Button size="desk" kind="line" onClick={() => tell(() => setHold('pause'))}><Pause size={16} weight="fill" aria-hidden />Pause</Button>
  ) : null;
  const actions = !signedOut && (
    <>
      {!phone && connected() && (
        <button type="button" aria-label="Import settings" onClick={() => openDialog('settings')} className="press grid size-11 place-items-center rounded-full text-label2">
          <GearSix size={21} aria-hidden />
        </button>
      )}
      <Button size="desk" kind={rows.length ? 'tonal' : 'primary'} onClick={() => openDialog('add')}><Plus size={18} weight="bold" aria-hidden />Add lessons</Button>
    </>
  );
  const back = (
    <Link to={APP_PATHS.songs} className="press -ml-2 flex h-11 w-fit items-center gap-0.5 rounded-full pr-3 text-callout text-tint-text">
      <CaretLeft size={20} weight="bold" aria-hidden />
      Songs
    </Link>
  );

  const groups: { title: string; rows: ReactNode[] | null; action?: ReactNode }[] = [
    { title: 'Ready to check', rows: shown('ready', (r) => <ToCheck key={r.id} row={r} acts={acts} />) },
    { title: 'Needs you', rows: shown('needs', (r) => <NeedsYou key={r.id} row={r} acts={acts} />) },
    { title: 'Looking up', rows: shown('looking', (r) => <Plain key={r.id} row={r} acts={acts} note={held === 'net' ? 'Looked up when you are back online' : held === 'all' ? 'Looked up when the helper goes on' : 'Asking YouTube about it'} />) },
    { title: held === 'all' ? 'On hold' : 'Now', action: pause, rows: shown('now', (r) => (r.job?.state === 'ready' ? <Plain key={r.id} row={r} acts={acts} note="Finished. Bringing it into Arpely" /> : <Running key={r.id} row={r} acts={acts} held={held} last={state?.last ?? null} />)) },
    { title: 'Waiting for the AI', rows: shown('waiting', (r) => <Plain key={r.id} row={r} acts={acts} note="Seen and heard. Only the AI part is left" />) },
    { title: 'Next', action: !busy && pause, rows: shown('next', (r, i, all) => <Queued key={r.id} row={r} place={i} end={i === all.length - 1} behind={i === 0 && reach === 'ready' && !!state?.busyForOther} move={move(i)} acts={acts} />, line) },
    {
      title: phone ? 'Saved for your computer' : 'Waiting for setup',
      action: !phone && at('saved').length > 0 && <Button size="desk" className="shrink-0 whitespace-nowrap" onClick={() => openDialog('setup')}><MonitorDown size={18} aria-hidden />Finish setup</Button>,
      rows: shown('saved', (r) => <Plain key={r.id} row={r} acts={acts} note={phone ? 'Starts when Arpely is open on your computer' : 'Your link is kept'} />),
    },
    { title: 'On another computer', rows: shown('elsewhere', (r) => <Plain key={r.id} row={r} acts={acts} note={r.record.last ? `On ${r.record.last.computer.name}` : 'Being imported there'} />) },
  ];

  const body = (
    <>
      <p role="status" className="sr-only">{said}</p>
      {trouble && <Banner trouble={opening.state === 'opening' && reach === 'absent' ? { text: 'Opening the helper.', tone: 'calm' } : trouble} onFix={fix} />}
      {note && <ErrLine className="mb-5">{note}</ErrLine>}
      {unread && <ErrLine className="mb-5" action={<Button size="desk" kind="plain" className="shrink-0" onClick={() => location.reload()}>Reload</Button>}>This browser could not read your list of lessons.</ErrLine>}
      {at('waiting').length > 0 && (state?.ai.state === 'ask' || state?.ai.state === 'asked') && <AskClaude asked={state.ai.state === 'asked'} tell={tell} />}
      {signedOut && (
        <EmptyState icon={<DeviceMobile size={26} aria-hidden />} title="Sign in to import from your phone" action={<Link to={`${APP_PATHS.settings}?section=account`} className={`${buttonClass()} w-full`}>Sign in</Link>}>
          Send links to your computer from here, and check finished songs anywhere.
        </EmptyState>
      )}
      {groups.map((g) => g.rows && <Group key={g.title} title={g.title} action={g.action}>{g.rows}</Group>)}
      {at('elsewhere').length > 0 && <p className="mb-7 px-1 text-footnote text-label2">Finished songs come here once Arpely has been open on that computer.</p>}
      {phone && at('saved').length > 0 && <p className="px-1 text-footnote leading-snug text-label2">First time? Open Arpely on your computer, and it will ask you to install a free app.</p>}
      {listed && !signedOut && groups.every((g) => !g.rows) && (
        <EmptyState icon={<MusicNotes size={26} weight="bold" aria-hidden />} title="No lessons here">Paste a guitar lesson from YouTube and it becomes a song you can practise.</EmptyState>
      )}
      {busy && !held && <p className="px-1 text-footnote text-label2">You can close Arpely. Importing goes on while this computer is awake.</p>}
      <AddLessons open={dialog === 'add'} onClose={close} onAdded={() => (phone || isSetUp(helper) ? toList() : switchTo('setup'))} />
      <Setup open={dialog === 'setup'} onClose={toList} />
      <ChangeAi open={dialog === 'ai' && !early} onClose={toList} />
      <ImportSettings open={dialog === 'settings' && !early} onClose={toList} onChangeAi={() => switchTo('ai')} />
    </>
  );
  if (desk) {
    return (
      <ReadingWidth size="form" className="px-8 pt-6 pb-16">
        {back}
        <PaneHeader title="Imports" actions={actions} />
        <div className="mt-3">{body}</div>
      </ReadingWidth>
    );
  }
  return (
    <>
      <div className="mb-3 flex min-h-11 flex-wrap items-center gap-2">
        {back}
        <div className="ml-auto flex flex-wrap justify-end gap-2">{actions}</div>
      </div>
      {body}
    </>
  );
}
