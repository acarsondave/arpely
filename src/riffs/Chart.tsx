import { useMemo, type ReactNode } from 'react';
import { Link } from '../app/router';
import { PencilSimple, Plus } from '../ui/icons';
import { Kbd } from '../ui/Kbd';
import { Seg } from '../ui/Seg';
import type { Song } from '../plan/songs';
import type { UserRiff } from '../store/db';
import type { SongState } from '../songs/songState';
import { songTab } from './chartTab';
import { useMyRiffs } from './mine';
import { editSongTabPath, newSongTabPath, tabFor } from './songTab';
import { TabRoll } from './TabRoll';

/*
 * The song chart's Chords / Tab switch, and the Tab view.
 * The tab is one line read left to right under a fixed playhead, chord names above their bar,
 * on the chart's clock. A song nobody has written a tab for plays its own chords as tab, and says so.
 */

export type ChartView = 'chords' | 'tab';
const VIEWS = [
  { value: 'chords', label: 'Chords' },
  { value: 'tab', label: 'Tab' },
] as const satisfies readonly { value: ChartView; label: string }[];

export function ViewSwitch({ s, desk }: { s: Pick<SongState, 'view' | 'setView'>; desk?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <Seg label="Chart view" tone={desk ? 'neutral' : 'tint'} options={VIEWS} value={s.view} onChange={s.setView} className={desk ? 'w-50' : 'w-full'} />
      {desk && <Kbd>T</Kbd>}
    </div>
  );
}

/** Where the tab came from, so chords written as tab never pass for a transcription, and the way to add or fix one. */
function Source({ song, saved, bars, hint }: { song: Song; saved: UserRiff | undefined; bars: number; hint?: ReactNode }) {
  const own = saved ? Math.ceil(saved.slots / saved.bar) : 0;
  const from = !saved ? 'Written from the chords' : own < bars ? `Tab to bar ${own}, then chords` : 'Your tab';
  return (
    <div className="flex h-11 min-w-0 items-center gap-2 pl-3 text-footnote font-semibold">
      <span className="min-w-0 flex-1 truncate text-label2">{hint || from}</span>
      <Link to={saved ? editSongTabPath(saved.id, song.id) : newSongTabPath(song.id)} className="press hover-fill flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-tint-text">
        {saved ? <PencilSimple size={16} weight="bold" aria-hidden /> : <Plus size={16} weight="bold" aria-hidden />}
        {saved ? 'Edit tab' : 'Add a tab'}
      </Link>
    </div>
  );
}

/** The source line where there's no room for it under the roll: a phone on its side carries it in the top bar. */
export function TabSource({ song, s }: { song: Song; s: SongState }) {
  const mine = useMyRiffs();
  return mine.status === 'ready' ? <Source song={song} saved={tabFor(mine.riffs, song.id)} bars={s.t.bars.length} /> : null;
}

/** The Tab view: the song's tab as one line, left to right, on every screen. */
export function TabChart({ song, s, center }: { song: Song; s: SongState; center?: boolean }) {
  const mine = useMyRiffs();
  const saved = tabFor(mine.riffs, song.id);
  const tab = useMemo(() => songTab(song, s.t, saved), [song, s.t, saved]);
  if (mine.status === 'loading') return <div className="flex-1" />;
  if (mine.status === 'failed') return <p className="flex-1 py-6 text-center text-callout text-label2">Tabs couldn’t be read on this device.</p>;
  return <TabRoll song={song} tab={tab} s={s} center={center} foot={center ? undefined : (hint) => <Source song={song} saved={saved} bars={s.t.bars.length} hint={hint} />} />;
}
