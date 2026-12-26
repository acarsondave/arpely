import { useEffect, useMemo, useRef, useState } from 'react';
import { soundProblem } from '../audio/speaker';
import { playNotes } from '../audio/tones';
import { X } from '../ui/icons';
import { navigate } from '../app/router';
import { APP_PATHS } from '../app/paths';
import { useShortcuts } from '../app/shortcuts';
import { playedUp, useGuitarPitch } from '../app/guitarPitch';
import type { UserRiff } from '../store/db';
import { InfoTip } from '../ui/InfoTip';
import { Kbd } from '../ui/Kbd';
import { useDesktop } from '../ui/media';
import { Seg } from '../ui/Seg';
import { Code } from './Code';
import { DeviceOnly } from './DeviceOnly';
import { BPM, GRID_BAR, gridOf, gridSlots, moveTo, riffRecord, TEMPO, writtenSlots, type Grid } from './draft';
import { riffPath } from './Drill';
import { Footer, LeaveAsk, NameField, PictureHint, Settings } from './EditorParts';
import { saveRiff } from './mine';
import { beatIn, beatsPerMinute } from './count';
import { midi, toAscii, type Note, type Riff } from './model';
import { songTabView, type SongTiming } from './songTab';
import { parseTab } from './parse';
import { Preview } from './preview';
import { usePlayback } from './usePlayback';
import { starterById } from './starters';
import { TapGrid } from './TapGrid';

/*
 * A riff goes in by tapping frets or pasting tab, with one live preview. Tapping comes first: it asks for
 * nothing but what the hand plays, while tab is mostly met as a picture, which can't be pasted.
 * A parse problem is pinned to its line and character, inline
 * under the text (never in a tip), with a one-tap fix when the parser knows the lookalike. The two
 * modes share the notes: switching to Tap carries the parsed notes over, and back writes them as tab.
 */

type Mode = 'paste' | 'tap';
type Tab = Pick<Riff, 'notes' | 'marks' | 'slots' | 'bar' | 'beat'>;
const MODES = [
  { value: 'tap', label: 'Tap notes' },
  { value: 'paste', label: 'Paste tab' },
] as const;
const gridTab = (g: Grid): Tab | null => (g.notes.length ? { notes: g.notes, marks: g.marks, slots: writtenSlots(g), bar: g.bar, beat: g.beat } : null);
const music = (t: Omit<Tab, 'slots'> | null) => JSON.stringify([t?.notes, t?.marks ?? [], t?.bar]);
/** Whether the draft has moved away from the ready-made riff it came from. */
const differs = (stock: UserRiff, draft: Tab | null, name: string, bpm: number) =>
  music(draft) !== music(stock) || name !== stock.name || bpm !== beatsPerMinute(stock) || (!!draft && beatIn(draft) !== beatIn(stock));

/** `song`: the riff is that song's tab, named and timed from it, and Save and Close go back to its chart. */
export function RiffEditor({ saved, start = 'tap', song }: { saved?: UserRiff; start?: Mode; song?: { id: string; title: string } & SongTiming }) {
  const desk = useDesktop();
  const [name, setName] = useState(saved?.name ?? song?.title ?? '');
  const [mode, setMode] = useState<Mode>(start);
  const [text, setText] = useState(() => (saved ? toAscii(saved).join('\n') : ''));
  const [bpm, setBpm] = useState(saved ? beatsPerMinute(saved) : TEMPO.start);
  // How a bar that can be counted two ways is, once the player says.
  const [picked, setPicked] = useState<{ bar: number; beat: number } | null>(saved?.beat ? { bar: saved.bar, beat: saved.beat } : null);
  const beatFor = (bar: number) => beatIn({ bar, beat: song ? bar / song.beats : picked?.bar === bar ? picked.beat : undefined });
  const [grid, setGrid] = useState<Grid>(() => {
    const from = saved?.bar ?? song?.bar ?? GRID_BAR;
    const g = gridOf(saved?.notes ?? [], from, saved?.marks, song?.bar, beatFor(from));
    // A saved tab is opened to look it over or fix it, and that starts from the top.
    return saved ? moveTo(g, 0) : g;
  });
  // The grid as Tap opened on it: the text is only written again when its music has changed, so unfinished text survives a look.
  const [opened, setOpened] = useState(grid);
  // How the bars in the text are counted, once that's known: a bar with one note in it can't say.
  const [count, setCount] = useState(saved?.bar ?? song?.bar);
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const play = usePlayback();
  const written = JSON.stringify([name, text, grid.notes, grid.marks, bpm, picked]);
  const [first] = useState(written);

  const parsed = useMemo(() => (mode === 'paste' && text.trim() ? parseTab(text, name, count) : null), [mode, text, name, count]); // not per playback frame
  const problem = parsed && !parsed.ok ? parsed.error : null;
  // While the text has a problem the preview holds the last tab that read, so the staff doesn't blank mid-fix.
  const [lastOk, setLastOk] = useState<Tab | null>(saved ?? null);
  if (parsed?.ok && music(parsed.riff) !== music(lastOk)) setLastOk(parsed.riff);
  const read = parsed?.ok ? { ...parsed.riff, beat: beatFor(parsed.riff.bar) } : null;
  const riff: Tab | null = mode === 'tap' ? gridTab(grid) : read;
  // A song's tab runs on the song's clock, however finely its bars are written.
  const slotsPerMinute = (r: Tab) => {
    if (song) return Math.min(BPM.max, Math.max(BPM.min, Math.round((60 * r.bar) / song.barSeconds)));
    // Left alone, a saved tempo stays exactly what it was, not its rounded beats.
    return saved && bpm === beatsPerMinute(saved) && beatIn(r) === beatIn(saved) ? saved.bpm : bpm * beatIn(r);
  };
  const field = useRef<HTMLInputElement>(null);
  const [nameless, setNameless] = useState(false);
  const dirty = written !== first;
  const back = song ? songTabView(song.id) : saved ? riffPath(saved.id) : APP_PATHS.songs;

  const switchTo = (m: Mode) => {
    if (m === mode) return;
    if (m === 'tap') {
      // With a problem in the text, the notes are the ones the preview still shows.
      const from = parsed?.ok ? parsed.riff : text.trim() ? lastOk : null;
      const bar = from?.bar ?? count ?? GRID_BAR;
      const g = gridOf(from?.notes ?? [], bar, from?.marks, song?.bar, beatFor(bar));
      setGrid(g);
      setOpened(g);
    } else if (music(grid) !== music(opened)) {
      const from = gridTab(grid);
      setText(from ? toAscii({ name, bpm, ...from }).join('\n') : '');
      setCount(grid.bar);
      // If that text can't be read back, the notes it was written from still stand.
      setLastOk(from);
    }
    setMode(m);
  };
  const saving = useRef(false);
  const save = async () => {
    if (!riff || problem || saving.current) return;
    if (!name.trim()) {
      setNameless(true);
      field.current?.focus();
      return;
    }
    saving.current = true;
    const record = riffRecord({ ...riff, name, bpm: slotsPerMinute(riff), songId: song?.id }, saved);
    try {
      await saveRiff(record);
      navigate(song ? songTabView(song.id) : riffPath(record.id), { replace: true });
    } catch {
      saving.current = false;
      setError(`The ${song ? 'tab' : 'riff'} couldn’t be saved on this device. Try again.`);
    }
  };
  const toggle = () => {
    if (play.at !== null || play.starting) play.stop();
    else if (riff) void play.start(riff, song ? song.barSeconds / riff.bar : 60 / slotsPerMinute(riff));
  };
  const up = playedUp(useGuitarPitch());
  const sound = (n: Omit<Note, 't'>) => void playNotes([{ midi: midi(n) + up, at: 0 }]).then(() => setError(null), (err: unknown) => setError(soundProblem(err)));
  // An edited ready-made riff as it came, back into the draft: nothing is replaced until Save.
  const stock = saved && saved.updatedAt > 0 ? starterById(saved.id) : undefined;
  const restore = (r: UserRiff) => {
    const g = moveTo(gridOf(r.notes, r.bar, r.marks, r.bar, beatIn(r)), 0);
    setName(r.name);
    setBpm(beatsPerMinute(r));
    setPicked({ bar: r.bar, beat: beatIn(r) });
    setGrid(g);
    setOpened(g);
    setText(toAscii(r).join('\n'));
    setCount(r.bar);
  };
  const changed = !!stock && differs(stock, riff, name, bpm);
  const leave = () => (dirty ? setLeaving(true) : navigate(back));

  useShortcuts({ Escape: () => (leaving ? setLeaving(false) : leave()), Space: () => riff && !leaving && toggle() });
  useEffect(() => {
    // ⌘S saves even from inside the tab text.
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 's') return;
      e.preventDefault();
      void save();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // A song's tab is named by its song.
  const named = !song && <NameField ref={field} name={name} missing={nameless} onChange={(v) => { setName(v); setNameless(false); }} desk={desk} />;
  const head = (
    <div className={`flex gap-3 ${desk ? 'items-center' : 'flex-col'}`}>
      {desk && named}
      <Seg label="How to enter" options={MODES} value={mode} onChange={switchTo} className={desk ? 'w-75' : ''} />
      {desk && <InfoTip text="Paste plain tab: one line per string, high e first. Bar lines keep it in time with the song; frets over 9 take two characters." />}
    </div>
  );

  const recount = (bar: number, beat: number) => {
    setPicked({ bar, beat });
    setGrid((g) => (g.bar === bar ? { ...g, beat, len: Math.max(1, Math.floor(beat / 2)) } : g));
  };
  const settings = !song && <Settings bpm={bpm} setBpm={setBpm} riff={riff} recount={recount} restore={changed ? () => restore(stock) : undefined} />;
  // Most tab a beginner meets is a picture under a video, and a picture can't be pasted.
  const picture = mode === 'paste' && (!text.trim() || problem?.kind === 'empty' || problem?.kind === 'lines');
  const input = mode === 'tap' ? <TapGrid g={grid} set={setGrid} onTap={sound} desk={desk} /> : (
    <>
      <Code text={text} setText={setText} err={problem} riff={read} onsets={parsed?.ok ? parsed.onsets : []} desk={desk} />
      {picture && <PictureHint onTap={() => switchTo('tap')} />}
    </>
  );
  const empty = { notes: [], slots: 2 * (song?.bar ?? GRID_BAR), bar: song?.bar ?? GRID_BAR };
  const shown = mode === 'tap' ? { ...grid, slots: Math.max(gridSlots(grid), riff ? 0 : empty.slots) } : (riff ?? (problem ? lastOk : null));
  const preview = <Preview tab={shown ?? empty} problem={!!problem} err={problem?.at} grid={mode === 'tap' ? grid : undefined} set={setGrid} now={play.at ?? undefined} desk={desk} hand={!song} />;

  return (
    <div className="flex h-full flex-col overflow-hidden bg-canvas pt-[env(safe-area-inset-top)] text-label">
      <header className={`flex shrink-0 items-center gap-2 ${desk ? 'h-16 px-6' : 'h-14 pl-2 pr-4'}`}>
        <button type="button" onClick={leave} aria-label="Close" className="press grid size-11 shrink-0 place-items-center">
          <span className={`grid size-9 place-items-center rounded-full bg-cell2 text-label2 ${desk ? 'hover-fill' : ''}`}>
            <X size={18} weight="bold" aria-hidden />
          </span>
        </button>
        {/* On a phone the name takes the title's place, so all six strings fit above the footer. */}
        <h1 className={!desk && named ? 'sr-only' : `min-w-0 flex-1 truncate font-bold tracking-tight ${desk ? 'text-title2' : 'text-title3'}`}>{song ? `${song.title} tab` : saved ? 'Edit riff' : 'New riff'}</h1>
        {desk ? <span className="ml-2"><Kbd>Esc</Kbd></span> : named}
      </header>
      <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${desk ? 'px-6' : 'px-4'}`}>
        {leaving && <LeaveAsk stay={() => setLeaving(false)} leave={() => navigate(back)} />}
        {desk ? (
          <div className="mx-auto flex w-full max-w-375 flex-col gap-4 pb-6 pt-2">
            {head}
            {settings}
            <div className={`grid items-start gap-5 ${mode === 'tap' ? 'grid-cols-1 xl:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]' : 'grid-cols-[minmax(0,5fr)_minmax(0,6fr)] items-stretch!'}`}>
              {mode === 'tap' ? input : <div className="flex flex-col gap-2">{input}</div>}
              {preview}
            </div>
          </div>
        ) : (
          <div className={`flex flex-col pb-4 pt-1 ${mode === 'tap' ? 'gap-2' : 'gap-3'}`}>
            {head}
            {mode === 'tap' ? <>{preview}{input}</> : <>{input}{preview}</>}
            {settings}
            <DeviceOnly />
          </div>
        )}
      </div>
      <Footer error={nameless ? 'Give the riff a name first.' : (error ?? play.problem ?? null)} ready={!!riff && !problem} playing={play.at !== null} starting={play.starting} toggle={toggle} save={() => void save()} saves={song ? 'Save tab' : 'Save riff'} desk={desk} />
    </div>
  );
}
