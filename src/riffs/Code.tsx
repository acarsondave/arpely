import { useRef } from 'react';
import { WarningCircle } from '../ui/icons';
import { fixAt } from './draft';
import { countLines, type Spot } from './countLines';
import { STRINGS, toAscii, type Riff } from './model';
import type { ParseError } from './parse';
import { STARTER_RIFFS } from './starters';

/** What tab looks like as text, with notes in it: six bare lines gave nothing to compare a paste with. */
const SAMPLE = STARTER_RIFFS[0] ? toAscii(STARTER_RIFFS[0]).join('\n') : STRINGS.map((n) => `${n}|----|`).join('\n');

/**
 * The tab text: a real textarea over a mirror that draws the line numbers' partner, the problem line's
 * wash and the bad character's wavy underline. Both scroll together, so the marks stay under the text.
 */
export function Code({ text, setText, err, riff, onsets, desk }: { text: string; setText: (t: string) => void; err: ParseError | null; riff: Riff | null; onsets: readonly Spot[]; desk: boolean }) {
  // On desktop the text card stretches to the preview's height beside it.
  const mirror = useRef<HTMLPreElement>(null);
  const shown = text || SAMPLE;
  const lines = shown.replace(/\r\n?/g, '\n').split('\n');
  const bad = err?.line ?? null;
  const counts = countLines(riff, onsets, lines);
  const fixed = err && err.line !== null && err.col !== null ? fixAt(text, err.line, err.col) : null;
  const type = desk ? 'text-callout' : 'text-footnote';
  return (
    <div className={`flex min-w-0 flex-col gap-2 ${desk ? 'flex-1' : ''}`}>
      <div className={`flex overflow-hidden rounded-panel ${desk ? 'flex-1' : ''} bg-cell font-mono leading-[1.9] shadow-[inset_0_0_0_1px_var(--sep)] focus-within:shadow-[inset_0_0_0_2px_var(--tint)] ${type}`}>
        <div className="shrink-0 select-none py-3" aria-hidden>
          {lines.map((_, i) => (
            <div key={i} className={`num w-9 pr-3 text-right ${i === bad ? 'bg-bad/10 font-bold text-bad shadow-[inset_3px_0_0_var(--bad)]' : 'text-label3'}`}>{i + 1}</div>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          {!text && <span className="pointer-events-none absolute bottom-2 right-3 rounded-full bg-cell2 px-2.5 py-1 font-sans text-footnote font-semibold leading-none text-label2">Example</span>}
          <pre ref={mirror} aria-hidden className="pointer-events-none absolute inset-0 m-0 overflow-hidden whitespace-pre py-3 pr-4 font-[inherit] text-transparent">
            {[...lines, ''].map((l, i) => (
              <div key={i} className={i === bad ? 'bg-bad/10' : counts.has(i) ? 'font-bold text-tint-text' : ''}>
                {counts.has(i) ? counts.get(i) : i === bad && err?.col !== null && err?.col !== undefined ? (
                  <>{l.slice(0, err.col)}<mark className="rounded-[3px] bg-bad/25 px-px text-transparent underline decoration-bad decoration-wavy decoration-2 underline-offset-4">{l.charAt(err.col) === '\t' ? ' ' : l.charAt(err.col)}</mark>{l.slice(err.col + 1)}</>
                ) : (l || ' ')}
              </div>
            ))}
          </pre>
          <textarea
            aria-label="Tab text"
            aria-invalid={!!err}
            aria-describedby={err ? 'riff-tab-error' : undefined}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onScroll={(e) => {
              if (mirror.current) mirror.current.scrollLeft = e.currentTarget.scrollLeft;
            }}
            placeholder={SAMPLE}
            wrap="off"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            rows={Math.max(6, lines.length) + 1}
            className="relative block w-full resize-none overflow-x-auto overflow-y-hidden whitespace-pre bg-transparent py-3 pr-4 font-[inherit] leading-[inherit] text-label caret-tint outline-none focus-visible:outline-none! placeholder:text-label3"
          />
        </div>
      </div>
      {err && (
        <div id="riff-tab-error" role="alert" className={`flex items-start gap-2 px-1 ${desk ? 'text-callout' : 'text-subhead'}`}>
          <WarningCircle size={18} weight="fill" className="mt-0.5 shrink-0 text-bad" aria-hidden />
          <p className="min-w-0 flex-1">
            {err.line !== null && err.col !== null && <span className="num font-semibold">Line {err.line + 1}, character {err.col + 1}: </span>}
            {err.message}
          </p>
          {fixed !== null && (
            <button type="button" onClick={() => setText(fixed)} className="press flex h-11 shrink-0 items-center rounded-full bg-cell2 px-4 font-semibold text-tint-text">Fix</button>
          )}
        </div>
      )}
    </div>
  );
}
