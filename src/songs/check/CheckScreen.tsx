import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { navigate, ROUTES } from '../../app/router';
import { useShortcuts } from '../../app/shortcuts';
import type { LessonSong } from '../../store/lessonSong';
import { Button } from '../../ui/Button';
import { ErrLine } from '../../ui/ErrLine';
import { ArrowCounterClockwise, CaretLeft, CaretRight, Check as Tick, X } from '../../ui/icons';
import { KeyHint } from '../../ui/Kbd';
import { useDesktop } from '../../ui/media';
import { DeleteZone, NewerEditNotice } from '../EditorNotices';
import { Deleted, deleteSong } from '../saveSong';
import { songPath } from '../search';
import { Chart, Nearby } from './Chart';
import { Checking } from './checking';
import { Clip } from './Clip';
import { barNumber, chordOf, partWith, sayLength, spanOf, type Edit } from './edits';
import { CapoEditor, ChordEditor, CountEditor, SpeedEditor } from './Editors';
import { Confirm, Question } from './Question';
import { AboutEditor, OrderEditor, PartsEditor } from './SongEditors';
import { StrumEditor } from './StrumEditor';
import { stopsOf, type Stop } from './stops';
import { sayTuning } from './ToCheck';
import { NO_CHORD, undraft } from '../../plan/lessonChart';

/*
 * Checking a song read from a lesson: the chart, the lesson at the bar in question, and one question at a time about
 * what the reading was unsure of. The same screen changes any of it later. Answers are kept as they are given.
 */

const FACTS = { speed: 'Speed', count: 'Beats in a bar', capo: 'Capo', strum: 'Strum', order: 'Order of the parts', parts: 'Parts', about: 'About the song' } as const;
type Fact = keyof typeof FACTS;
/** What was opened by hand, in place of the question. */
type Open = { chords: readonly string[] } | { fact: Fact; parts?: readonly string[] };

const newVisit = () => crypto.randomUUID();
type Change = (edit: Edit, visit?: string) => void;

/** A question's own changes are one visit, so one Undo brings the question back as it was first asked. */
function Asked({ stop, song, change, onOther }: { stop: Stop; song: LessonSong; change: Change; onOther: () => void }) {
  const [visit] = useState(newVisit);
  return <Question stop={stop} song={song} edit={(to) => change(to, visit)} tune={(to) => change((l) => ({ ...to(l), doubts: l.doubts }), visit)} onOther={onOther} />;
}

function OwnEdit({ open, song, change, onDone }: { open: Open; song: LessonSong; change: Change; onDone: () => void }) {
  const desk = useDesktop();
  const [visit] = useState(newVisit);
  const edit = (to: Edit) => change(to, visit);
  const card = useRef<HTMLDivElement>(null);
  /** Something typed that can't be used is pointed at, not dropped. */
  const done = () => {
    const bad = card.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (bad) bad.focus();
    else onDone();
  };
  const chords = 'chords' in open ? open.chords : [];
  const [first] = chords;
  const chord = chordOf(song, first);
  const title = 'fact' in open ? FACTS[open.fact] : `${chord?.name ?? NO_CHORD}, ${sayLength(chord?.beats ?? 0, song.beatsPerBar)}`;
  const editors = () => {
    if (!('fact' in open)) return <ChordEditor song={song} chords={chords} edit={edit} onGone={onDone} />;
    const p = { song, edit };
    return {
      speed: <SpeedEditor {...p} />,
      count: <CountEditor {...p} />,
      capo: <CapoEditor {...p} />,
      strum: <StrumEditor {...p} parts={open.parts} />,
      order: <OrderEditor {...p} />,
      parts: <PartsEditor {...p} />,
      about: <AboutEditor {...p} />,
    }[open.fact];
  };
  return (
    <div ref={card}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-title3 font-semibold outline-none" tabIndex={-1} data-card-title>{title}</h2>
          {first && chord && (
            <p className="num mt-0.5 text-footnote font-medium text-label2">
              {partWith(song, first)?.label}, bar {barNumber(song, first)}
              {chords.length > 1 && `, and ${chords.length - 1} more like it`}
            </p>
          )}
        </div>
        <button type="button" aria-label="Close" onClick={onDone} className="press hover-fill -mt-1.5 -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-label2">
          <X size={18} weight="bold" aria-hidden />
        </button>
      </div>
      {!desk && chords.length > 0 && <Nearby song={song} picked={chords} />}
      {editors()}
      <Confirm>
        <Button className="w-full" onClick={done}>Done</Button>
      </Confirm>
    </div>
  );
}

/** What is true of the whole song, each a tap from being changed. */
function Facts({ song, onOpen }: { song: LessonSong; onOpen: (fact: Fact) => void }) {
  const chips: [Fact, string][] = [
    ['speed', song.bpm === null ? 'Speed not known' : `${Math.round(song.bpm)} bpm`],
    ['count', `${song.beatsPerBar} beats a bar`],
    ['capo', song.capo ? `Capo ${song.capo}` : 'No capo'],
    ['strum', song.strums.some((s) => s.slots || s.picking) ? 'Strum' : 'No strum yet'],
    ['order', 'Order'],
    ['parts', 'Parts'],
    ['about', 'Name'],
  ];
  return (
    <div role="group" aria-label="About the song" className="mb-5 flex flex-wrap gap-2">
      {chips.map(([fact, label]) => (
        <button key={fact} type="button" onClick={() => onOpen(fact)} className="press hover-fill num h-11 rounded-full bg-cell px-4 text-subhead font-semibold card-edge">{label}</button>
      ))}
    </div>
  );
}

/** Nothing in question: after the last answer, or because the song was opened just to change something. */
function Clear({ answered, draft, onDone }: { answered: boolean; draft: boolean; onDone: () => void }) {
  return (
    <>
      {answered && (
        <span className="mb-3 grid size-11 place-items-center rounded-full bg-ok-bg text-ok">
          <Tick size={22} weight="bold" aria-hidden />
        </span>
      )}
      <h2 className="text-title3 font-semibold outline-none" tabIndex={-1} data-card-title>{answered ? 'Nothing left to check' : 'Change anything'}</h2>
      <p className="mt-1 mb-4 text-callout leading-snug text-label2">{answered ? 'Look it over once more if you like. Any chord opens to be changed.' : 'Any chord in the chart opens to be changed, and so do the speed, capo, strum and order.'}</p>
      <Button data-lead className="w-full" onClick={onDone}>{draft ? 'Save song' : 'Done'}</Button>
    </>
  );
}

type Props = {
  saved: LessonSong;
  /** An edit this version can't read has synced in: nothing may replace it. */
  unread: boolean;
  /** The reader is deleting it here, so its going is no news to them. */
  onDeleting?: (now: boolean) => void;
};

export function CheckScreen({ saved, unread, onDeleting }: Props) {
  const desk = useDesktop();
  const [checking] = useState(() => new Checking(saved));
  const { song, past, unsaved, newer, adopted } = useSyncExternalStore(checking.subscribe, () => checking.state);
  useEffect(() => checking.arrived(saved), [checking, saved]);
  useEffect(() => {
    const hold = (e: BeforeUnloadEvent) => checking.kept() || e.preventDefault();
    addEventListener('beforeunload', hold);
    return () => {
      removeEventListener('beforeunload', hold);
      // The browser's own Back asks nothing, so an answer that couldn't be kept gets one more try.
      void checking.save();
    };
  }, [checking]);
  const card = useRef<HTMLElement>(null);
  const phoneScroll = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [open, setOpen] = useState<Open | null>(null);
  const [lost, setLost] = useState(false);
  /** Asked to leave while an answer can't be kept. */
  const [leaving, setLeaving] = useState(false);
  const [about, setAbout] = useState(adopted);
  // What was open belonged to the copy this one replaced.
  if (about !== adopted) {
    setAbout(adopted);
    setOpen(null);
  }

  const draft = !!song.draft;
  const stops = stopsOf(song);
  const total = Math.max(song.asked ?? 0, stops.length);
  const index = Math.min(at, Math.max(0, stops.length - 1));
  const stop = open ? undefined : stops[index];
  const cardKey = open ? JSON.stringify(open) : (stop?.id ?? 'done');
  const picked = open ? ('chords' in open ? open.chords : []) : stop?.kind === 'chord' ? stop.chords : [];

  // Each new card takes focus, so the keyboard and a screen reader land on the question, not on a button that has gone.
  const shown = useRef(cardKey);
  useEffect(() => {
    if (shown.current === cardKey) return;
    shown.current = cardKey;
    card.current?.querySelector<HTMLElement>('[data-card-title]')?.focus({ preventScroll: true });
  }, [cardKey]);

  // On a phone the card sits above the chart: go up to it, and come back to the same chord after.
  const cameFrom = useRef<number | null>(null);
  const openCard = (next: Open) => {
    setOpen(next);
    cameFrom.current ??= phoneScroll.current?.scrollTop ?? null;
    phoneScroll.current?.scrollTo({ top: 0 });
  };
  const closeCard = () => {
    setOpen(null);
    if (cameFrom.current !== null) phoneScroll.current?.scrollTo({ top: cameFrom.current });
    cameFrom.current = null;
  };
  // A chart that isn't saved has no page of its own to go back to.
  const go = () => navigate(checking.state.song.draft ? ROUTES.songs.path : songPath(song.id), { replace: true });
  const leave = async () => {
    await checking.save();
    if (checking.kept() || unread) go();
    else setLeaving(true);
  };
  const finish = () => {
    checking.change(undraft);
    return leave();
  };
  /** Closes whatever is open and goes to the question it brought back. */
  const undo = () => {
    const before = new Set(stops.map((s) => s.id));
    checking.undo();
    const back = stopsOf(checking.state.song).findIndex((s) => !before.has(s.id));
    setOpen(null);
    if (back >= 0) setAt(back);
  };
  const remove = async () => {
    setLost(false);
    try {
      await checking.save();
      onDeleting?.(true);
      await deleteSong(song.id, checking.stored);
    } catch (e) {
      if (!(e instanceof Deleted)) {
        onDeleting?.(false);
        setLost(true);
        return false;
      }
    }
    navigate(ROUTES.songs.path, { replace: true });
    return true;
  };
  useShortcuts({
    Enter: () => card.current?.querySelector<HTMLButtonElement>('[data-lead]')?.click(),
    Escape: () => (open ? closeCard() : void leave()),
    ArrowRight: () => !open && setAt(Math.max(0, Math.min(stops.length - 1, index + 1))),
    ArrowLeft: () => !open && setAt(Math.max(0, index - 1)),
    u: undo,
  });

  const step = (by: -1 | 1, label: string, icon: ReactNode, off: boolean) => (
    <button type="button" aria-label={label} disabled={off} onClick={() => setAt(index + by)} className="press hover-fill grid size-11 place-items-center rounded-full text-label2 disabled:text-label3">{icon}</button>
  );
  const body = open ? (
    <OwnEdit open={open} song={song} change={checking.change} onDone={closeCard} />
  ) : stop ? (
    <Asked stop={stop} song={song} change={checking.change} onOther={() => setOpen(stop.kind === 'chord' ? { chords: stop.chords } : { fact: 'strum', parts: song.sections.filter((p) => p.strum === stop.doubt.strum).map((p) => p.id) })} />
  ) : (
    <Clear answered={past.length > 0 || draft} draft={draft} onDone={() => void finish()} />
  );
  const question = (
    <section ref={card} aria-label="Check" className="rounded-panel bg-cell p-4 card-edge">
      {stop && total > 1 && (
        <div className="relative z-10 float-right -mt-2.5 -mr-2 ml-1 flex items-center">
          <span className="num text-footnote font-semibold text-label2" role="status">{total - stops.length + index + 1} of {total}</span>
          {step(-1, 'Previous', <CaretLeft size={18} weight="bold" aria-hidden />, index === 0)}
          {step(1, 'Leave it for now', <CaretRight size={18} weight="bold" aria-hidden />, index >= stops.length - 1)}
        </div>
      )}
      <div key={cardKey} className="fx-pop">{body}</div>
    </section>
  );
  const clip = <Clip lesson={song.lesson.id} span={spanOf(song, picked[0])} />;
  const chart = (
    <>
      <Facts song={song} onOpen={(fact) => openCard({ fact })} />
      <Chart song={song} picked={picked} follow={desk} onPick={(chord) => openCard({ chords: [chord] })} onStrum={(part) => openCard({ fact: 'strum', parts: [part] })} />
      {!unread && !newer && <div className="mt-8 border-t border-sep pt-4"><DeleteZone title={song.title} builtIn={false} onDelete={remove} desk={desk} /></div>}
    </>
  );
  const undoBtn = (
    <Button size="desk" kind="line" disabled={!past.length || !!newer} onClick={undo}>
      <ArrowCounterClockwise size={17} aria-hidden />
      Undo
    </Button>
  );
  const retry = <Button size="desk" kind="plain" className="shrink-0" onClick={() => void checking.save()}>Try again</Button>;
  const problem = unread
    ? 'Changes aren’t being saved. This song has an edit this version of Arpely can’t read.'
    : lost
      ? 'The song couldn’t be deleted. Try again.'
      : null;

  return (
    // Enter on a button here always presses that button: "Hear it" clicked and then pressed again must not answer the question.
    <div className="flex h-full flex-col overflow-hidden bg-canvas pt-[env(safe-area-inset-top)] text-label" onKeyDown={(e) => e.key === 'Enter' && e.target instanceof HTMLButtonElement && e.stopPropagation()}>
      <header className={`flex shrink-0 items-center gap-2 ${desk ? 'h-16 border-b border-sep px-6' : 'h-14 pr-4 pl-2'}`}>
        <KeyHint label={draft ? 'Back to songs' : 'Back to the song'} keys={['Esc']} side="bottom">
          <button type="button" aria-label={draft ? 'Back to songs' : 'Back to the song'} onClick={() => void leave()} className="press grid size-11 shrink-0 place-items-center text-tint-text">
            <CaretLeft size={24} weight="bold" aria-hidden />
          </button>
        </KeyHint>
        <div className="min-w-0 flex-1 leading-tight">
          <h1 className={`truncate font-bold tracking-tight ${desk ? 'text-title2' : 'text-title3'}`}>{song.title}</h1>
          <div className="truncate text-footnote text-label2">{[song.artist, sayTuning(song)].filter(Boolean).join(' · ')}</div>
        </div>
        {desk ? <KeyHint label="Undo" keys={['U']} side="bottom">{undoBtn}</KeyHint> : undoBtn}
        {stops.length > 0 && <Button size="desk" kind="tonal" onClick={() => void finish()}>{draft ? 'Save as it is' : 'Done'}</Button>}
      </header>
      {problem && <ErrLine className="mx-4 mt-2">{problem}</ErrLine>}
      {(unsaved || (leaving && newer)) && (
        <ErrLine className="mx-4 mt-2" action={!leaving && retry}>
          {leaving ? 'Your last change isn’t on this device yet. It is lost if you leave now.' : 'Your last change couldn’t be kept on this device. Leave this page open.'}
          {leaving && (
            <span className="mt-1.5 flex flex-wrap gap-1.5">
              {!newer && retry}
              <Button size="desk" kind="plain" onClick={go}>Leave without it</Button>
            </span>
          )}
        </ErrLine>
      )}
      {newer && <NewerEditNotice desk={desk} onNewer={checking.takeNewer} onDraft={checking.keepMine} />}
      {desk ? (
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_clamp(--spacing(85),32vw,--spacing(115))]">
          <div className="thin-scroll min-h-0 overflow-y-auto overscroll-contain p-6">
            <div className="mx-auto max-w-3xl">{chart}</div>
          </div>
          <aside aria-label="The lesson" className="thin-scroll min-h-0 overflow-y-auto overscroll-contain border-l border-sep p-5">
            <div className="grid gap-4">
              {clip}
              {question}
            </div>
          </aside>
        </div>
      ) : (
        <div ref={phoneScroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-1 pb-8">
          {/* A grid of its own height: one squeezed into the scroller lets a line that wraps shrink under the next card. */}
          <div className="grid gap-4">
            {clip}
            {question}
            <div className="mt-3 min-w-0">{chart}</div>
          </div>
        </div>
      )}
    </div>
  );
}
