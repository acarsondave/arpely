import { useEffect, useRef, useState } from 'react';
import type { StrumPattern } from '../../audio/pattern';
import { playPattern } from '../../audio/strumPlay';
import type { LessonSong } from '../../store/lessonSong';
import { UNKNOWN_BPM } from '../../plan/lessonChart';
import { Button } from '../../ui/Button';
import { ErrLine } from '../../ui/ErrLine';
import { SpeakerHigh } from '../../ui/icons';
import { Seg } from '../../ui/Seg';
import { ARROW, Strum as Strip } from '../parts';
import { slottedStrum } from '../strum';
import { emptyStrum, setStrum, strumOf, type Strum } from './edits';
import type { EditorProps } from './Editors';

const HEARD = { D: 'down', U: 'up' } as const;

/** Plays a strum at the song's speed, one at a time. The app's guitar has no slap, so a slap is heard as a rest. */
function useHear(song: LessonSong) {
  const [failed, setFailed] = useState(false);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  const hear = async ({ slots, bars }: Strum) => {
    setFailed(false);
    stop.current?.();
    const strokes = [...slots].map((c) => (c === 'D' || c === 'U' ? HEARD[c] : 'rest'));
    const pattern: StrumPattern = { name: 'Strum', strokes, counts: [], perClick: 1, group: 2 };
    const stepsPerBeat = slots.length / bars / song.beatsPerBar;
    try {
      stop.current = (await playPattern(pattern, (song.bpm ?? UNKNOWN_BPM) * stepsPerBeat)).stop;
    } catch {
      setFailed(true);
    }
  };
  return { hear, problem: failed && <ErrLine className="mt-2">This browser can’t play sound.</ErrLine> };
}

/** A strum on its count, a strip for each bar it lasts. */
function Strips({ strum: { slots, bars }, beats, onTap }: { strum: Strum; beats: number; onTap?: (slot: number) => void }) {
  const steps = slots.length / bars;
  return (
    <div className="grid gap-2">
      {Array.from({ length: bars }, (_, i) => <Strip key={i} bar={slottedStrum(slots.slice(i * steps, (i + 1) * steps), beats)} now={-1} frozen onTap={onTap && ((slot) => onTap(i * steps + slot))} />)}
    </div>
  );
}

/** Shapes most songs use, offered after the lesson's own. */
const COMMON: Record<number, string[]> = { 3: ['D-D-D-', 'D-DUDU'], 4: ['D-DU-UDU', 'D-D-D-D-', 'D-D-DUDU'], 6: ['D--D--', 'DUDUDU'] };
const OFFERED = 5;
const NEXT: Record<string, string> = { '-': 'D', D: 'U', U: 'X', X: '-' };
const say = (slots: string) => [...slots].map((c) => ({ D: 'down', U: 'up', X: 'slap' })[c] ?? 'rest').join(', ');

/** Picks or taps out a strum. `offers` come first: what the reading thinks it sounds like. */
export function StrumPicker({ song, now, offers = [], onPick }: { song: LessonSong; now: Strum | null; offers?: readonly string[]; onPick: (s: Strum) => void }) {
  const { hear, problem } = useHear(song);
  const beats = song.beatsPerBar;
  const shown = now?.slots ? now : { slots: emptyStrum(beats), bars: 1 };
  const all: Strum[] = [...offers.map((slots) => ({ slots, bars: 1 })), ...song.strums.filter((s) => s.slots), ...(COMMON[beats] ?? []).map((slots) => ({ slots, bars: 1 }))];
  const options = [...new Map(all.map(({ slots, bars }) => [`${bars} ${slots}`, { slots, bars }])).values()].slice(0, OFFERED);
  const cycle = (slot: number) => onPick({ ...shown, slots: [...shown.slots].map((c, i) => (i === slot ? (NEXT[c] ?? c) : c)).join('') });
  return (
    <div>
      <ul className="grid gap-1.5" aria-label="Strums">
        {options.map((o) => {
          const on = o.slots === now?.slots && o.bars === now.bars;
          return (
            <li key={`${o.bars} ${o.slots}`} className="flex items-center gap-1.5">
              <button type="button" aria-pressed={on} aria-label={say(o.slots)} onClick={() => onPick(o)} className={`press num min-h-11 min-w-0 flex-1 rounded-full px-4 py-2 text-left text-callout font-semibold tracking-widest ${on ? 'bg-tint text-on-tint' : 'hover-fill bg-cell2 text-label'}`}>
                {[...o.slots].map((c) => (c === 'D' || c === 'U' || c === 'X' ? ARROW[c] : '·')).join(' ')}
              </button>
              <button type="button" aria-label={`Hear ${say(o.slots)}`} onClick={() => void hear(o)} className="press hover-fill grid size-11 shrink-0 place-items-center rounded-full bg-cell2 text-tint-text">
                <SpeakerHigh size={18} aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
      {problem}
      <p className="mt-4 mb-2 text-footnote text-label2">Or tap each count to make your own</p>
      <Strips strum={shown} beats={beats} onTap={cycle} />
    </div>
  );
}

/** The strum of some parts, or of the whole song. */
export function StrumEditor({ song, edit, parts = [] }: EditorProps & { parts?: readonly string[] }) {
  // Every pick is made from the song as it was on opening, so narrowing to one part gives the others theirs back.
  const [from] = useState(song);
  const all = from.sections.map((p) => p.id);
  const some = parts.length > 0 && parts.length < all.length ? parts : all.slice(0, 1);
  const uniform = new Set(from.sections.map((p) => p.strum)).size === 1;
  const [scope, setScope] = useState<'song' | 'part'>((parts.length ? parts.length === all.length : uniform) ? 'song' : 'part');
  const [picked, setPicked] = useState<Strum | null>(null);
  const here = song.sections.find((p) => p.id === some[0]);
  const now = picked ?? strumOf(song, here) ?? null;
  const pick = (s: Strum, on = scope) => {
    setPicked(s);
    edit(() => setStrum(from, s, on === 'song' ? all : some));
  };
  const widen = (to: typeof scope) => {
    setScope(to);
    // "Whole song" with nothing picked yet still means it: this part's strum, everywhere.
    if (now?.slots && (picked || to === 'song')) pick(now, to);
  };
  const picking = picked ? undefined : strumOf(from, here)?.picking;
  return (
    <div>
      {picking && <p className="mb-3 text-subhead text-label2">The lesson picks this one: {picking}</p>}
      <StrumPicker song={song} now={now} onPick={(s) => pick(s)} />
      {all.length > 1 && <Seg className="mt-4" label="Use it for" value={scope} onChange={widen} options={[{ value: 'song', label: 'Whole song' }, { value: 'part', label: <span className="truncate">{some.length > 1 ? `${some.length} parts` : here?.label}</span> }]} />}
    </div>
  );
}

/** Plays a strum worked out by ear, so it can be held against the lesson before it is called right. */
export function HearStrum({ song, id }: { song: LessonSong; id: string | undefined }) {
  const { hear, problem } = useHear(song);
  const strum = song.strums.find((s) => s.id === id);
  if (!strum) return null;
  return (
    <div className="mb-3">
      <Strips strum={strum} beats={song.beatsPerBar} />
      <Button size="desk" kind="tonal" className="mt-3" onClick={() => void hear(strum)}>
        <SpeakerHigh size={17} aria-hidden />
        Hear it
      </Button>
      {problem}
    </div>
  );
}
