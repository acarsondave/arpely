/* The coach's voices: the list the Voice row opens (VoiceRow.tsx). */
import { useEffect, useRef, useState } from 'react';
import { chooseVoice, removeVoice, sampleDir, useVoiceInUse, useVoiceStates, VOICES } from '../app/coachVoices';
import { previewVoice, sleepCoach, stopCoach } from '../audio/coach';
import { storageSentence } from '../store/db';
import { Check, Play, Stop, Trash } from '../ui/icons';
import { spoken, Storage, type Voice } from './voiceParts';

/** How long a tapped Remove waits for the second tap that confirms it. */
const CONFIRM_MS = 3000;
/** A second tap sooner than this is a double tap on the bin, not a confirm the player could have read. */
const READ_MS = 300;

/**
 * The coach's voices, one line each: hear it, pick it, and what it takes on this device. Tapping a row picks the
 * voice, saving it first when it isn't on this device; the play button is a short sample, streamed, so listening
 * costs no storage. A saved voice can be removed; the app's own can't. Not a radio group: arrowing through radios
 * would pick, and picking a voice that isn't saved starts a download.
 */
export function VoicePicker({ desk, asked, setAsked, note, setNote }: { desk: boolean; asked: string | null; setAsked: (id: string | null) => void; note: string | null; setNote: (note: string | null) => void }) {
  const inUse = useVoiceInUse();
  const states = useVoiceStates();
  const [hearing, setHearing] = useState<string | null>(null);
  const [removed, setRemoved] = useState<string | null>(null);
  // Each sample gets a turn number, so a stopped sample ending late can't clear the one that replaced it.
  const turn = useRef(0);
  // Closing the list ends the sample with it.
  const sounding = useRef(false);
  useEffect(() => {
    sounding.current = !!hearing;
  }, [hearing]);
  useEffect(() => () => void (sounding.current && sleepCoach()), []);
  const hear = (v: Voice) => {
    const mine = ++turn.current;
    if (hearing === v.id) {
      setHearing(null);
      stopCoach();
      return sleepCoach();
    }
    setHearing(v.id);
    setNote(null);
    const s = states[v.id]?.status;
    previewVoice(sampleDir(v), v.preview, s === 'app' || s === 'saved', (problem) => {
      if (turn.current !== mine) return;
      setHearing(null);
      if (problem) setNote(problem.message);
    });
  };
  const done = [() => setNote(null), (err: unknown) => setNote(storageSentence(err))] as const;
  const removedAt = useRef({ id: '', at: 0 });
  const pick = (id: string, at: number) => {
    // The end of a double tap on Remove lands here, where the button was: it must not save the voice again.
    if (id === removedAt.current.id && at - removedAt.current.at < READ_MS) return;
    setAsked(id);
    setRemoved(null);
    chooseVoice(id).then(...done);
  };
  const names = useRef<Record<string, HTMLButtonElement | null>>({});
  // Remove takes two taps: the first turns the bin into a Remove button for a few seconds, the second deletes.
  const [confirming, setConfirming] = useState<string | null>(null);
  const askedAt = useRef(0);
  useEffect(() => {
    if (!confirming) return;
    const t = setTimeout(() => setConfirming(null), CONFIRM_MS);
    return () => clearTimeout(t);
  }, [confirming]);
  const remove = (v: Voice, at: number) => {
    if (confirming !== v.id) {
      askedAt.current = at;
      // Nothing is said when a confirm lapses, unless another voice is still saving: its result is heard then.
      if (!confirming && asked && states[asked]?.status !== 'saving') setAsked(null);
      return setConfirming(v.id);
    }
    if (at - askedAt.current < READ_MS) return;
    removedAt.current = { id: v.id, at };
    setConfirming(null);
    if (hearing === v.id) hear(v);
    setAsked(v.id);
    setRemoved(null);
    // The Remove button goes with the save, so focus moves to the voice's name rather than falling to the page.
    names.current[v.id]?.focus();
    // Said once the files are gone, so a failed delete never reads "removed" next to its error.
    removeVoice(v.id).then(() => (setRemoved(v.id), done[0]()), done[1]);
  };
  return (
    <>
      <ul aria-label="Coach voice" className={desk ? 'p-1.5' : 'mt-1 overflow-hidden rounded-card bg-(--sheet-cell)'}>
        {VOICES.map((v) => {
          const s = states[v.id];
          const on = inUse === v.id;
          const playing = hearing === v.id;
          return (
            <li key={v.id} className={desk ? 'rounded-lg' : 'first:rounded-t-card last:rounded-b-card [&+li]:hair-t'}>
              <div className={`row-split relative flex items-center rounded-[inherit] ${desk ? 'min-h-12 ps-1' : 'min-h-14 ps-2.5 pe-1'}`}>
                {/* Above the row's own button, which covers the whole line. */}
                <button type="button" aria-label={`${playing ? 'Stop' : 'Hear'} ${v.name}`} aria-pressed={playing} onClick={() => hear(v)} className="press hover-fill relative z-1 grid size-11 shrink-0 place-items-center rounded-full">
                  <span className={`grid size-8 place-items-center rounded-full transition-colors duration-(--dur-fast) ${playing ? 'bg-tint text-on-tint' : 'bg-cell2 text-label'}`}>
                    {playing ? <Stop size={16} weight="fill" aria-hidden /> : <Play size={16} weight="fill" aria-hidden />}
                  </span>
                </button>
                <button type="button" ref={(el) => void (names.current[v.id] = el)} aria-pressed={on} onClick={(e) => pick(v.id, e.timeStamp)} className="row-act flex min-h-11 min-w-0 flex-1 items-center gap-2 ps-2 text-left">
                  <span className={`truncate text-body ${on ? 'font-semibold' : ''}`}>{v.name}</span>
                  {on && <Check size={18} weight="bold" className="shrink-0 text-tint-text" aria-hidden />}
                  <Storage v={v} s={s} />
                </button>
                {s?.status === 'saved' &&
                  (confirming === v.id ? (
                    <button type="button" aria-label={`Confirm: remove ${v.name}`} onClick={(e) => remove(v, e.timeStamp)} className="press hover-fill relative z-1 grid h-11 shrink-0 place-items-center rounded-full px-3 text-subhead font-semibold text-bad-text">
                      Remove
                    </button>
                  ) : (
                    <button type="button" aria-label={`Remove ${v.name}`} onClick={(e) => remove(v, e.timeStamp)} className="press hover-fill relative z-1 grid size-11 shrink-0 place-items-center rounded-full text-label2">
                      <Trash size={18} aria-hidden />
                    </button>
                  ))}
              </div>
            </li>
          );
        })}
      </ul>
      <p aria-live="polite" className="sr-only">
        {confirming
          ? `Tap Remove again to remove ${VOICES.find((v) => v.id === confirming)?.name ?? ''}`
          : spoken(VOICES.find((v) => v.id === asked), asked ? states[asked] : undefined, inUse, removed === asked)}
      </p>
      {note && <p role="alert" className="px-4 py-2.5 text-footnote text-bad-text">{note}</p>}
    </>
  );
}
