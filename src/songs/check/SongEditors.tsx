import { useEffect, useRef, useState } from 'react';
import { Button } from '../../ui/Button';
import { ErrLine } from '../../ui/ErrLine';
import { ArrowDown, ArrowUp, Plus, Repeat, Trash, X } from '../../ui/icons';
import { Field } from '../../ui/parts';
import { youtubeIdOf } from '../timings';
import { addPart, orderOf, removePart, renamePart, setOrder } from './edits';
import type { EditorProps } from './Editors';

/* The editors for the song as a whole: the order of its parts, the parts themselves, and what it is called. */

const icon = 'press hover-fill grid size-11 shrink-0 place-items-center rounded-full text-label2 disabled:text-label3';
const input = 'h-12 w-full min-w-0 rounded-card bg-cell2 px-4 text-body text-label placeholder:text-label3';

export function OrderEditor({ song, edit }: EditorProps) {
  const order = orderOf(song);
  const label = (id: string) => song.sections.find((p) => p.id === id)?.label ?? '';
  const put = (next: string[]) => edit((l) => setOrder(l, next));
  const list = useRef<HTMLOListElement>(null);
  const moved = useRef<{ to: number; by: -1 | 1 } | null>(null);
  // Focus goes with the part, or pressing the same key again would move the one that took its place.
  useEffect(() => {
    if (!moved.current) return;
    const { to, by } = moved.current;
    moved.current = null;
    const [up, down] = list.current?.children[to]?.querySelectorAll('button') ?? [];
    const [same, other] = by < 0 ? [up, down] : [down, up];
    (same?.disabled ? other : same)?.focus();
  });
  const swap = (i: number, by: -1 | 1) => {
    moved.current = { to: i + by, by };
    put(order.map((x, j) => (j === i ? (order[i + by] ?? x) : j === i + by ? (order[i] ?? x) : x)));
  };
  return (
    <div>
      <ol ref={list} className="grid gap-1">
        {order.map((id, i) => (
          <li key={i} className="flex min-h-11 items-center rounded-xl bg-cell2 pl-3.5">
            <span className="min-w-0 flex-1 truncate text-callout font-medium">{label(id)}</span>
            <button type="button" className={icon} aria-label={`Move ${label(id)} up`} disabled={i === 0} onClick={() => swap(i, -1)}><ArrowUp size={17} aria-hidden /></button>
            <button type="button" className={icon} aria-label={`Move ${label(id)} down`} disabled={i === order.length - 1} onClick={() => swap(i, 1)}><ArrowDown size={17} aria-hidden /></button>
            <button type="button" className={icon} aria-label={`Repeat ${label(id)}`} onClick={() => put(order.toSpliced(i, 0, id))}><Repeat size={17} aria-hidden /></button>
            <button type="button" className={icon} aria-label={`Take ${label(id)} out`} disabled={order.length === 1} onClick={() => put(order.toSpliced(i, 1))}><X size={17} aria-hidden /></button>
          </li>
        ))}
      </ol>
      <div role="group" aria-label="Add to the end" className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-footnote text-label2" aria-hidden>Add</span>
        {song.sections.map((p) => (
          <button key={p.id} type="button" onClick={() => put([...order, p.id])} className="press hover-fill h-11 max-w-full truncate rounded-full bg-cell2 px-3.5 text-subhead font-medium">{p.label}</button>
        ))}
      </div>
    </div>
  );
}

/** Kept as one change when the box is left, or closed under the reader, so Undo takes back a name, not a letter. */
function TextBox({ label, value, placeholder, need, bad, onKeep }: { label: string; value: string; placeholder?: string; /** It can't be emptied. */ need?: boolean; bad?: boolean; onKeep: (text: string) => void }) {
  const [typed, setTyped] = useState(value);
  // The box follows the song when an undo changes it underneath, unless something is being typed.
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    setShown(value);
    if (typed === shown) setTyped(value);
  }
  const keep = () => {
    const text = typed.trim();
    if (need && !text) setTyped(value);
    else if (text !== value) onKeep(text);
  };
  const last = useRef(keep);
  useEffect(() => {
    last.current = keep;
  });
  useEffect(() => () => last.current(), []);
  return <input aria-label={label} aria-invalid={bad} value={typed} placeholder={placeholder} onChange={(e) => setTyped(e.target.value)} onBlur={keep} onKeyDown={(e) => e.key === 'Enter' && keep()} className={input} />;
}

export function PartsEditor({ song, edit }: EditorProps) {
  return (
    <div>
      <ul className="grid gap-1.5">
        {song.sections.map((p, i) => (
          <li key={p.id} className="flex items-center gap-1">
            <TextBox label={`Name of part ${i + 1}`} value={p.label} need onKeep={(label) => edit((l) => renamePart(l, p.id, label))} />
            <button type="button" className={icon} aria-label={`Remove ${p.label}`} disabled={song.sections.length === 1} onClick={() => edit((l) => removePart(l, p.id))}><Trash size={18} aria-hidden /></button>
          </li>
        ))}
      </ul>
      <Button size="desk" kind="tonal" className="mt-2.5" onClick={() => edit((l) => addPart(l, `Part ${l.sections.length + 1}`))}>
        <Plus size={17} weight="bold" aria-hidden />
        Add a part
      </Button>
    </div>
  );
}

export function AboutEditor({ song, edit }: EditorProps) {
  const [badLink, setBadLink] = useState(false);
  const link = (text: string) => {
    const id = text ? youtubeIdOf(text) : undefined;
    setBadLink(id === null);
    if (id === null) return;
    edit((l) => {
      const { youtubeId, ...rest } = l;
      return id ? { ...l, youtubeId: id } : youtubeId ? rest : l;
    });
  };
  return (
    <div className="grid gap-3">
      <Field label="Song"><TextBox label="Song" value={song.title} need onKeep={(title) => edit((l) => ({ ...l, title }))} /></Field>
      <Field label="Artist"><TextBox label="Artist" value={song.artist} placeholder="Optional" onKeep={(artist) => edit((l) => ({ ...l, artist }))} /></Field>
      <Field label="Recording to play along to"><TextBox label="YouTube link of the recording" value={song.youtubeId ? `youtu.be/${song.youtubeId}` : ''} placeholder="YouTube link, optional" bad={badLink} onKeep={link} /></Field>
      {badLink && <ErrLine>That isn’t a YouTube link.</ErrLine>}
    </div>
  );
}
