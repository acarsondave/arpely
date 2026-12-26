/* Settings → Strum patterns: deleting a saved pattern leaves an Undo row in the gap it left, saying how many
   routine tasks drilled it (they fall back to the first built-in until it's restored). */
import { useEffect, useRef, useState } from 'react';
import { patternOf, type StrumPattern } from '../audio/pattern';
import { NameTakenError, removePattern, restorePattern, type Removed } from '../app/strumPatterns';
import { storageSentence } from '../store/db';
import { library, useLibrary } from '../store/library';
import { ArrowCounterClockwise } from '../ui/icons';

type Gone = { removed: Removed; uses: number | null };

export function usePatternUndo({ saved, builtIns, desk, setNote }: { saved: readonly StrumPattern[]; builtIns: number; desk: boolean; setNote: (note: string | null) => void }) {
  const lib = useLibrary();
  const [gone, setGone] = useState<Gone | null>(null);
  const [said, setSaid] = useState('');
  const undoing = useRef(false);
  const undoButton = useRef<HTMLButtonElement>(null);
  /** Set after a restore; the row's Delete button takes focus once it is back in the list. */
  const refocus = useRef<string | null>(null);
  // A deep link to this section is the first screen of the session, so it reads the routines itself.
  useEffect(() => {
    void library.load();
  }, []);
  // Unknown (null) until the routines have loaded: the row then says the count is unknown rather than say 0.
  const usesOf = (p: StrumPattern) => (lib.status === 'ready' ? lib.routines.flatMap((r) => r.tasks).filter((t) => t.drill === 'pattern' && !t.strum && patternOf(t, saved).name === p.name).length : null);

  const remove = (p: StrumPattern) => {
    const uses = usesOf(p);
    return removePattern(p.name).then(
      (removed) => {
        setNote(null);
        if (!removed) return;
        setGone({ removed, uses });
        setSaid(`${p.name} deleted`);
      },
      (err: unknown) => setNote(storageSentence(err)),
    );
  };

  const undo = () => {
    if (!gone || undoing.current) return;
    undoing.current = true;
    const { name } = gone.removed.entry;
    // Set before the save: the list re-renders with the row as the store updates, ahead of the promise.
    refocus.current = name;
    restorePattern(gone.removed)
      .then(
        () => {
          setGone(null);
          setNote(null);
          setSaid(`${name} restored`);
        },
        (err: unknown) => {
          refocus.current = null;
          // The optimistic row (and its focused Delete) went with the rollback; focus returns to Undo.
          requestAnimationFrame(() => undoButton.current?.focus());
          // A pattern made since holds the name, so this Undo can never work: drop the row, keep the reason.
          if (err instanceof NameTakenError) setGone(null);
          setNote(err instanceof NameTakenError ? err.message : storageSentence(err));
        },
      )
      .finally(() => (undoing.current = false));
  };

  // The Delete button left with its row; focus lands on Undo, where it was.
  useEffect(() => {
    if (gone) undoButton.current?.focus();
  }, [gone]);
  useEffect(() => {
    const name = refocus.current;
    if (!name || !saved.some((p) => p.name === name)) return;
    refocus.current = null;
    document.querySelector<HTMLElement>(`[aria-label="${CSS.escape(`Delete ${name}`)}"]`)?.focus();
  }, [saved]);

  const row = gone && (
    <div className={`flex items-center gap-3 ${desk ? 'min-h-9' : 'min-h-18 pr-1.5 pl-4'}`}>
      <span id="pattern-undo" className="min-w-0 flex-1 truncate text-subhead text-label2">
        <s className="decoration-label3">{gone.removed.entry.name}</s>
        <span className="sr-only"> deleted</span>
        {gone.uses !== 0 && <span className="num ms-2 text-footnote">{gone.uses === null ? 'Task count unknown' : gone.uses === 1 ? '1 task used it' : `${gone.uses} tasks used it`}</span>}
      </span>
      <button ref={undoButton} type="button" aria-describedby="pattern-undo" onClick={undo} className={`press flex shrink-0 items-center gap-1.5 rounded-full px-3.5 text-subhead font-semibold text-tint-text ${desk ? 'hover-fill h-9' : 'h-11'}`}>
        <ArrowCounterClockwise size={17} weight="bold" aria-hidden />
        Undo
      </button>
    </div>
  );
  return {
    remove,
    row,
    /** Where the Undo row sits among built-ins + saved: in the gap the deleted pattern left. */
    at: gone ? builtIns + Math.min(gone.removed.at, saved.length) : -1,
    /** Mounted from the start so screen readers hear each delete and restore. */
    announcer: (
      <p role="status" className="sr-only">
        {said}
      </p>
    ),
  };
}
