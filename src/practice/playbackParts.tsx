import type { ReactNode } from 'react';
import { Check, Info, SpeakerHigh, X } from '../ui/icons';
import { noteName } from '../drills/finderQuiz';
import { CLEAN_TO_RAISE } from '../drills/playbackQuiz';

/* Play it back's pieces. */

export type Slot = 'idle' | 'given' | 'sound' | 'wait' | 'ok' | 'near' | 'miss';
export type Says = 'ok' | 'tip' | 'miss';

/** `still` drops the pop: a key answer shows its verdict without motion. */
export function Said({ kind, children, still }: { kind: Says; children: ReactNode; still?: boolean }) {
  const icon = kind === 'ok' ? <Check size={16} weight="bold" /> : kind === 'tip' ? <Info size={16} weight="bold" /> : <X size={16} weight="bold" />;
  const tone = kind === 'ok' ? 'bg-ok/15 text-ok' : kind === 'tip' ? 'bg-tint/12 text-tint-text' : 'bg-bad/15 text-bad';
  return (
    <p className={`${still ? '' : 'fx-pop'} inline-flex h-10 max-w-full items-center gap-2 rounded-full px-4 text-callout font-semibold ${tone}`}>
      <span className="shrink-0" aria-hidden>
        {icon}
      </span>
      <span className="truncate text-label">{children}</span>
    </p>
  );
}

/**
 * One note of the phrase. Only the given start and what has been played show a name: the phrase is never
 * printed before it's played. Four notes fit at 64px and five or six at 40px, inside a 320 screen's 288.
 */
function NoteSlot({ s, name, heard, small }: { s: Slot; name?: string; heard?: string; small?: boolean }) {
  const look: Record<Slot, string> = {
    idle: 'bg-cell2',
    given: 'b7-ring-quiet bg-cell text-label',
    sound: 'bg-tint text-on-tint',
    wait: 'b7-wait bg-cell',
    ok: 'fx-pop bg-ok text-canvas',
    near: 'border-2 border-dashed border-tint bg-tint/12 text-tint-text',
    miss: 'bg-cell2 text-label2',
  };
  const box = small ? 'size-10 text-title3' : 'size-16 text-title2';
  return (
    <span className={`relative grid shrink-0 place-items-center ${box}`}>
      {s === 'sound' && <span className="b1-ripple absolute inset-0 rounded-full bg-tint/45" aria-hidden />}
      <span className={`relative grid place-items-center rounded-full font-bold ${box} ${look[s]}`}>
        {s === 'sound' ? <SpeakerHigh size={small ? 18 : 26} weight="fill" /> : s === 'miss' ? <s className="decoration-bad decoration-[0.09em]">{heard}</s> : s === 'near' ? heard : s === 'given' || s === 'ok' ? name : null}
      </span>
    </span>
  );
}

/** The level, and its clean phrases in a row; hollow pips after an eased level. */
export function Streak({ n, level, eased }: { n: number; level: number; eased?: boolean }) {
  return (
    <span className="flex items-center gap-2.5" role="img" aria-label={`Level ${level}. ${n} of ${CLEAN_TO_RAISE} clean in a row.`}>
      <span className="num inline-flex h-8 items-center rounded-full bg-cell2 px-3 text-subhead font-semibold text-label2">Lv {level}</span>
      <span className="flex gap-1">
        {Array.from({ length: CLEAN_TO_RAISE }, (_, i) => (
          <span key={i} className={`size-2.5 rounded-full ${i < n ? 'bg-tint' : eased ? 'border-2 border-label2' : 'bg-label3-graphic'} ${i === n - 1 ? 'fx-pop' : ''}`} />
        ))}
      </span>
    </span>
  );
}

/** The phrase as a row of notes; `small` where five or more, or a neck below, need the room. */
export function PhraseRow({ slots, phrase, heard, small }: { slots: readonly Slot[]; phrase: readonly number[]; heard?: string; small: boolean }) {
  return (
    <div className={`flex items-center justify-center ${small ? 'gap-1.5' : 'gap-2'}`} role="img" aria-label={`The phrase, ${phrase.length} notes`}>
      {slots.map((x, i) => (
        <NoteSlot key={i} s={x} small={small} name={noteName(phrase[i] as number)} heard={heard} />
      ))}
    </div>
  );
}
