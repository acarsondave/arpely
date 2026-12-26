/* Strum patterns. The built-ins, locked,
   then the ones you made; each plays. New pattern: a name and eight beats you tap through down, up, rest, in a
   sheet on the phone and a side panel on desktop. A pattern task whose name matches one drills it. */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { BUILT_IN, type StrumPattern } from '../audio/pattern';
import { soundProblem } from '../audio/speaker';
import { playPattern } from '../audio/strumPlay';
import { addPattern, NAME_MAX, nameTaken, patternProblem, useSavedPatterns } from '../app/strumPatterns';
import { useShortcuts } from '../app/shortcuts';
import { storageSentence } from '../store/db';
import { Button } from '../ui/Button';
import { ArrowDown, ArrowUp, Lock, Play, Plus, Stop, Trash } from '../ui/icons';
import { InfoTip } from '../ui/InfoTip';
import { KeyHint } from '../ui/Kbd';
import { useDesktop } from '../ui/media';
import { Overlay } from '../ui/parts';
import { ErrLine } from '../ui/ErrLine';
import { usePatternUndo } from './patternUndo';
import { Group, Note } from './rows';

type Beat = 'down' | 'up' | 'rest';
const NEXT: Record<Beat, Beat> = { down: 'up', up: 'rest', rest: 'down' };
const WORD: Record<Beat, string> = { down: 'down', up: 'up', rest: 'rest' };
const COUNTS = ['1', '&', '2', '&', '3', '&', '4', '&'];
const START: Beat[] = ['down', 'rest', 'down', 'rest', 'down', 'rest', 'down', 'rest'];
const written = (b: readonly Beat[]) => b.map((s) => (s === 'down' ? 'D' : s === 'up' ? 'U' : '-')).join('');

/* The editor's open state, shared by the header's + and the section body. */
let editing = false;
const listeners = new Set<() => void>();
const setEditing = (v: boolean) => {
  editing = v;
  listeners.forEach((l) => l());
};
const useEditing = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => editing,
  );

export const patternCount = (saved: readonly StrumPattern[]) => String(BUILT_IN.length + saved.length);

/** The pattern as a row of beat wells: an arrow per stroke, a dot per rest; each beat's first slot a shade deeper. */
function PatBar({ strokes, size = 'sm', bad = false, onTap }: { strokes: readonly Beat[]; size?: 'sm' | 'lg'; bad?: boolean; onTap?: (i: number) => void }) {
  const lg = size === 'lg';
  // A 6/8 bar with strums between its clicks takes a row for each half.
  const rows = strokes.length > 8 ? 'grid grid-cols-6' : 'flex';
  return (
    <span className={`${rows} ${onTap ? '-mx-0.5' : 'gap-1'}`} role={onTap ? 'group' : 'img'} aria-label={onTap ? 'Pattern, tap a beat to change it' : strokes.map((b) => WORD[b]).join(' ')}>
      {strokes.map((b, i) => {
        const glyph = b === 'down' ? <ArrowDown size={lg ? 22 : 14} weight="bold" /> : b === 'up' ? <ArrowUp size={lg ? 22 : 14} weight="bold" /> : <span className="size-1.5 rounded-full bg-current" />;
        const cls = `${lg ? 'h-14' : 'h-7'} grid flex-1 place-items-center rounded-lg ${b === 'rest' ? 'text-label3' : 'text-label'} ${i % 2 === 0 ? 'bg-(--pat-well)' : 'pat-well-off'} ${bad ? 'shadow-(--ring-bad)' : ''}`;
        return onTap ? (
          <button key={i} type="button" aria-label={`Beat ${i + 1}: ${WORD[b]}`} onClick={() => onTap(i)} className="press min-w-0 flex-1 px-0.5">
            <span className={`w-full ${cls}`}>{glyph}</span>
          </button>
        ) : (
          <span key={i} className={`min-w-4.5 ${cls}`} aria-hidden>
            {glyph}
          </span>
        );
      })}
    </span>
  );
}

/** Plays one pattern at a time; starting another stops the first. */
function usePlayer() {
  const [playing, setPlaying] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const live = useRef<{ stop: () => void; end: ReturnType<typeof setTimeout> } | null>(null);
  // Bumped by every stop, so a start that resolves after another tap or after leaving is silenced, not kept.
  const turn = useRef(0);
  const stop = () => {
    turn.current++;
    if (live.current) {
      clearTimeout(live.current.end);
      live.current.stop();
    }
    live.current = null;
    setPlaying(null);
  };
  useEffect(() => stop, []);
  const toggle = (key: string, p: StrumPattern) => {
    const was = playing;
    stop();
    if (was === key) return;
    setPlaying(key);
    const mine = turn.current;
    playPattern(p).then(
      (h) => {
        if (mine !== turn.current) return h.stop();
        live.current = { stop: h.stop, end: setTimeout(() => setPlaying((k) => (k === key ? null : k)), h.seconds * 1000) };
        setNote(null);
      },
      (err: unknown) => {
        if (mine !== turn.current) return;
        setPlaying(null);
        setNote(soundProblem(err));
      },
    );
  };
  return { playing, note, toggle, stop };
}

function Editor({ onClose }: { onClose: () => void }) {
  const desk = useDesktop();
  const [name, setName] = useState('');
  const [beats, setBeats] = useState<Beat[]>(START);
  const [note, setNote] = useState<string | null>(null);
  const player = usePlayer();
  const strum = written(beats);
  const problem = patternProblem(name, strum);
  const noStrum = !/[DU]/.test(strum);
  const taken = !!name.trim() && nameTaken(name);
  const save = () => {
    if (problem) return;
    player.stop();
    addPattern(name, strum).then(onClose, (err: unknown) => setNote(storageSentence(err)));
  };
  const draft: StrumPattern = { name, strokes: beats, counts: COUNTS, perClick: 2, group: 2 };
  return (
    <Overlay
      open
      desk="side"
      onClose={onClose}
      title="New pattern"
      footer={
        <div className={`flex w-full gap-3 ${desk ? 'justify-end' : ''}`}>
          <Button kind="tonal" size={desk ? 'desk' : 'md'} className={desk ? '' : 'flex-1'} onClick={onClose}>
            Cancel
          </Button>
          <Button size={desk ? 'desk' : 'md'} flat className={desk ? '' : 'flex-1'} disabled={!!problem} onClick={save}>
            Save
          </Button>
        </div>
      }
    >
      <form
        className={desk ? 'px-6 pt-5 pb-6 [--pat-well:var(--cell2)]' : '[--pat-well:var(--sheet-cell)]'}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label className="mb-1.5 block px-1 text-footnote font-semibold text-label2" htmlFor="pat-name">
          Name
        </label>
        <input id="pat-name" className="field w-full" autoComplete="off" maxLength={NAME_MAX} value={name} placeholder="Pattern name" aria-invalid={taken || undefined} onChange={(e) => setName(e.target.value)} />
        {taken && <ErrLine className="mt-3">{problem ?? ''}</ErrLine>}
        <div className={`mb-1.5 flex items-center justify-between px-1 ${desk ? 'mt-6' : 'mt-5'}`}>
          <span className="text-footnote font-semibold text-label2">Eight beats</span>
          <span className="flex items-center gap-1 text-footnote text-label2">
            <ArrowDown size={13} weight="bold" aria-hidden />·<ArrowUp size={13} weight="bold" aria-hidden />·<span className="mx-0.5 size-1.5 rounded-full bg-label3" aria-hidden />
            <InfoTip text={`${desk ? 'Click' : 'Tap'} a beat to cycle down, up, rest.`} />
          </span>
        </div>
        <PatBar strokes={beats} size="lg" bad={noStrum} onTap={(i) => setBeats((b) => b.map((x, j) => (j === i ? NEXT[x] : x)))} />
        <div className={`num -mx-0.5 mt-1.5 flex justify-between px-0.5 text-label2 ${desk ? 'text-footnote' : 'text-caption'}`} aria-hidden>
          {COUNTS.map((c, i) => (
            <span key={i} className="flex-1 text-center">
              {c}
            </span>
          ))}
        </div>
        {noStrum ? (
          <div className="mt-4">
            <ErrLine className="mt-3">Add at least one strum</ErrLine>
          </div>
        ) : (
          <button type="button" onClick={() => player.toggle('draft', draft)} className="press mx-auto mt-4 flex h-11 items-center gap-2 rounded-full bg-(--pat-well) px-4 text-subhead font-semibold text-tint-text">
            {player.playing ? <Stop size={16} weight="fill" aria-hidden /> : <Play size={16} weight="fill" aria-hidden />}
            {player.playing ? 'Stop' : 'Hear it'}
          </button>
        )}
        <Note>{note ?? player.note}</Note>
      </form>
    </Overlay>
  );
}

/** The section title's action: + on the phone header, a labelled button on desktop (N). */
export function NewPatternButton() {
  const desk = useDesktop();
  const open = useEditing();
  useShortcuts({ n: () => setEditing(true) }, { enabled: desk && !open });
  return desk ? (
    <KeyHint label="New pattern" keys={['N']}>
      <Button size="desk" flat onClick={() => setEditing(true)}>
        <Plus size={18} weight="bold" aria-hidden />
        New pattern
      </Button>
    </KeyHint>
  ) : (
    <button type="button" aria-label="New pattern" onClick={() => setEditing(true)} className="press -me-2 grid size-11 place-items-center rounded-full text-tint-text">
      <Plus size={22} weight="bold" />
    </button>
  );
}

/** The Undo card fills a grid cell beside a taller pattern card, so its row centres in it. */
const UNDO_CARD = 'flex flex-col justify-center rounded-card bg-cell p-4 pt-3 card-edge';

export function Patterns() {
  const desk = useDesktop();
  const saved = useSavedPatterns();
  const open = useEditing();
  const player = usePlayer();
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => () => setEditing(false), []);
  const all = [...BUILT_IN, ...saved];
  const undo = usePatternUndo({ saved, builtIns: BUILT_IN.length, desk, setNote });
  const remove = (p: StrumPattern) => {
    if (player.playing === p.name) player.stop();
    void undo.remove(p);
  };
  const play = (p: StrumPattern) => {
    const on = player.playing === p.name;
    return (
      <button type="button" aria-label={`${on ? 'Stop' : 'Play'} ${p.name}`} aria-pressed={on} onClick={() => player.toggle(p.name, p)} className={`press grid shrink-0 place-items-center rounded-full text-tint-text ${desk ? 'hover-fill size-9' : 'size-11'}`}>
        {on ? <Stop size={desk ? 19 : 20} weight="fill" /> : <Play size={desk ? 19 : 20} weight="fill" />}
      </button>
    );
  };
  const end = (p: StrumPattern, builtIn: boolean) =>
    builtIn ? (
      <span role="img" aria-label="Built in" className={`grid shrink-0 place-items-center text-label3 ${desk ? 'size-9' : 'size-11'}`}>
        <Lock size={16} weight="fill" />
      </span>
    ) : (
      <button type="button" aria-label={`Delete ${p.name}`} onClick={() => remove(p)} className={`press grid shrink-0 place-items-center rounded-full text-label2 ${desk ? 'hover-fill size-9' : 'size-11'}`}>
        <Trash size={desk ? 19 : 20} />
      </button>
    );
  return (
    <>
      {desk ? (
        <ul className="grid gap-4 [--pat-well:var(--cell2)] lg:grid-cols-2 2xl:grid-cols-3" aria-label="Saved patterns">
          {all.flatMap((p, i) => [
            ...(i === undo.at ? [<li key="undo" className={UNDO_CARD}>{undo.row}</li>] : []),
            <li key={p.name} className="rounded-card bg-cell p-4 pt-3 card-edge">
              <div className="mb-3 flex items-center gap-1">
                <span className="min-w-0 flex-1 truncate text-body font-semibold">{p.name}</span>
                {play(p)}
                {end(p, i < BUILT_IN.length)}
              </div>
              <PatBar strokes={p.strokes} size="lg" />
            </li>,
          ])}
          {undo.at === all.length && <li className={UNDO_CARD}>{undo.row}</li>}
        </ul>
      ) : (
        <Group label="Saved patterns" className="[--pat-well:var(--cell2)]">
          {all.flatMap((p, i) => [
            ...(i === undo.at ? [<div key="undo">{undo.row}</div>] : []),
            <div key={p.name} className="flex min-h-15 items-center gap-3 pr-1.5 pl-4">
              <div className="min-w-0 flex-1 py-2">
                <div className="mb-1.5 truncate text-subhead font-semibold">{p.name}</div>
                <PatBar strokes={p.strokes} />
              </div>
              {play(p)}
              {end(p, i < BUILT_IN.length)}
            </div>,
          ])}
          {undo.at === all.length && undo.row}
        </Group>
      )}
      <Note>{note ?? player.note}</Note>
      {undo.announcer}
      {open && <Editor onClose={() => setEditing(false)} />}
    </>
  );
}
