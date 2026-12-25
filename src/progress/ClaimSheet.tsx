import { Button } from '../ui/Button';
import { InfoTip } from '../ui/InfoTip';
import { HandPalm } from '../ui/icons';
import { Overlay } from '../ui/parts';
import type { JourneyModule } from './journey';
import { SkGlyph } from './SkGlyph';

const CLAIM_TIP = 'The app still listens when you play these. A measured result replaces your word.';

/** The "I already know it" sheet: what a claim on module `m` marks, before the write. */
export function Claim({ m, from, desk, open, busy, error, onClose, onConfirm }: { m: JourneyModule; from: number; desk: boolean; open: boolean; busy: boolean; error: string | null; onClose: () => void; onConfirm: () => void }) {
  const many = from < m.n;
  return (
    <Overlay
      open={open}
      size="sm"
      onClose={onClose}
      title={`Module ${m.n}`}
      footer={
        <>
          <Button kind="tonal" className="flex-1" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button className="flex-1" disabled={busy} onClick={onConfirm}>Mark known</Button>
        </>
      }
    >
      <div className={desk ? 'px-6 pb-5' : ''}>
        <h3 className={`${desk ? 'text-callout font-semibold' : 'text-center text-title3 font-bold tracking-tight'} ${many ? '' : 'mb-3'}`}>{m.title}</h3>
        {/* A claim marks every module up to this one, so the sheet says so before the write. */}
        {many && <p className={`num mt-0.5 mb-3 text-footnote text-label2 ${desk ? '' : 'text-center'}`}>Marks Modules {from}–{m.n} known</p>}
        <ul className="overflow-hidden rounded-card bg-cell2/60 [&>*+*]:shadow-[0_-.5px_0_var(--sep)]">
          {m.skills.map((k) => (
            <li key={k.title} className="flex min-h-13 items-center gap-3 px-4">
              <SkGlyph k={k} />
              <span className="min-w-0 flex-1 truncate text-body">{k.title}</span>
              {/* Only what isn't measured yet changes; a heard skill keeps its result. */}
              {(k.state === 'todo' || k.state === 'near') && (
                <span role="img" aria-label="becomes your word" className="grid size-7 shrink-0 place-items-center rounded-full bg-cell">
                  <HandPalm size={16} weight="fill" aria-hidden />
                </span>
              )}
            </li>
          ))}
        </ul>
        <div className={`mt-3 flex items-center gap-1 text-footnote text-label2 ${desk ? '' : 'justify-center'}`}>
          Ticks on your word, not measured
          <InfoTip text={CLAIM_TIP} label="About your word" />
        </div>
        {error && <p role="alert" className="mt-3 text-footnote text-bad">{error}</p>}
      </div>
    </Overlay>
  );
}
