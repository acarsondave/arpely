import { useState } from 'react';
import { matching } from '../app/matching';
import { storageSentence } from '../store/db';
import type { Matching } from '../store/prefTypes';
import { Target } from '../ui/icons';
import { InfoTip } from '../ui/InfoTip';
import { Seg } from '../ui/Seg';
import { Tile } from '../ui/Tile';

const MATCHING: readonly { value: Matching; label: string }[] = [
  { value: 'standard', label: 'Standard' },
  { value: 'strict', label: 'Strict' },
];

/** Which strums of the right chord a drill counts. */
export function MatchingRow() {
  const value = matching.use();
  const readError = matching.useReadError();
  const [saveNote, setNote] = useState<string | null>(null);
  const note = saveNote ?? (readError ? storageSentence(readError) : null);
  const choose = (v: Matching) =>
    void matching.set(v).then(
      () => setNote(null),
      (err: unknown) => setNote(storageSentence(err)),
    );
  return (
    <>
      <div className="flex min-h-13 flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2">
        <Tile hue="practice"><Target size={19} weight="bold" /></Tile>
        <span className="flex min-w-0 flex-1 items-center gap-1 text-body">
          Matching
          <InfoTip label="About matching" text="Strict counts clean chords only. Standard adds partial ones, with strings that didn't ring. Wrong chords never count." />
        </span>
        <Seg label="Matching" options={MATCHING} value={value} onChange={choose} fit className="w-full sm:w-auto" />
      </div>
      {note && <p role="alert" className="px-4 py-2.5 text-footnote text-bad">{note}</p>}
    </>
  );
}
