import { useEffect, useEffectEvent, useState } from 'react';
import { audioInput } from '../audio/browser';
import { hearDelay } from '../audio/hearDelay';
import { isNewPair, keepDelay, usePairInUse } from '../audio/headphonePair';
import { micIsWorn } from '../audio/soundOut';
import { storageSentence } from '../store/db';
import { SrLive } from '../ui/feedback';
import { Check, Headphones, Microphone } from '../ui/icons';
import { InfoTip } from '../ui/InfoTip';
import './headphoneCheck.css';

const TIP = 'Headphones play the click a little late. Arpely listens once to learn how much, so your timing is scored fairly.';
const LOUDER = 'Turn the volume up and hold the side that plays right against the microphone.';

export type HeadphoneCheckState = { state: 'listening' | 'heard' | 'unheard'; clicks: number; note: string | null; again: () => void; skip: () => void };

/** How long the tick shows before the player is sent on. */
const SHOWN_MS = 1200;

/** Measures the pair in use while mounted, from the start again when the pair changes. `onDone`: skipped, measured and seen to be, or nothing left to measure. */
export function useHeadphoneCheck(onDone: () => void): HeadphoneCheckState {
  const pair = usePairInUse();
  const [turn, setTurn] = useState(0);
  const key = `${pair}|${turn}`;
  const fresh = { key, state: 'listening' as HeadphoneCheckState['state'], clicks: 0 };
  const [run, setRun] = useState(fresh);
  const [note, setNote] = useState<string | null>(null);
  const now = run.key === key ? run : fresh;
  const keep = (delay: number | null) => {
    if (pair !== null) keepDelay(pair, delay).catch((err: unknown) => setNote(storageSentence(err, 'This check')));
  };
  const found = useEffectEvent(keep);
  const goOn = useEffectEvent(onDone);
  const heard = now.state === 'heard';
  useEffect(() => {
    // A tick that couldn't be saved stays, to be read.
    if (!heard || note) return;
    const id = setTimeout(goOn, SHOWN_MS);
    return () => clearTimeout(id);
  }, [heard, note]);
  const [first] = useState(pair);
  useEffect(() => {
    // Unplugged, or changed for a pair that is already known.
    if (pair === null || (pair !== first && !isNewPair())) goOn();
  }, [pair, first]);
  useEffect(() => {
    const graph = audioInput.clock;
    if (pair === null || !graph) return;
    return hearDelay(graph, audioInput, {
      click: (clicks) => setRun({ key, state: 'listening', clicks }),
      done: (delay) => {
        if (delay !== null) found(delay);
        setRun((r) => ({ ...r, key, state: delay === null ? 'unheard' : 'heard' }));
      },
    });
  }, [pair, key]);
  return {
    ...now,
    note,
    again: () => setTurn((n) => n + 1),
    skip: () => {
      // Only a pair nothing is known about: a skip never takes a measured delay away.
      if (isNewPair()) keep(null);
      onDone();
    },
  };
}

/** The picture of the check: one side of the headphones at the mic, a ring for each click it plays, and what to do in five words. */
export function HeadphonePicture({ check: { state, clicks, note } }: { check: HeadphoneCheckState }) {
  const pair = usePairInUse();
  const [name = ''] = pair?.split('|') ?? [];
  // The headphones' own mic sits on one of the sides.
  const title = state === 'heard' ? 'All set' : state === 'unheard' ? 'Didn’t hear the click' : micIsWorn() ? 'Hold both sides together' : 'Hold one side to the mic';
  const heard = state === 'heard';
  return (
    <div className="flex max-w-full flex-col items-center gap-6 text-center sideways:flex-row sideways:text-left">
      <SrLive>{note ? `${title}. ${note}` : `${title}.`}</SrLive>
      <div className="relative h-36 w-50 shrink-0" data-check={state} aria-hidden>
        <span className={`absolute top-6 left-0 grid size-24 place-items-center rounded-full ${heard ? 'bg-ok text-canvas' : state === 'unheard' ? 'bg-cell2 text-label2' : 'bg-tint text-on-tint'}`}>
          {heard ? <Check size={44} weight="bold" className="fx-pop" /> : <Microphone size={44} weight="fill" />}
        </span>
        <span className="hp-side absolute top-4 right-0 grid size-28 place-items-center">
          {state === 'listening' && clicks > 0 && <span key={clicks} className="hp-click absolute inset-2 rounded-full border-2 border-tint" />}
          <Headphones size={88} weight="duotone" className={heard ? 'text-ok' : state === 'unheard' ? 'text-label2' : 'text-label'} />
        </span>
      </div>
      <div className="flex max-w-full min-w-0 flex-col items-center gap-1 sideways:items-start">
        <h2 className="flex items-center text-title2 font-bold">
          {title}
          {!heard && <span className="ml-1"><InfoTip text={state === 'unheard' ? LOUDER : TIP} /></span>}
        </h2>
        <p className={`max-w-full text-callout text-label2 ${note ? 'text-balance' : 'truncate'}`}>{note ?? (name || 'If you’re on headphones')}</p>
      </div>
    </div>
  );
}
