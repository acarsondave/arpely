import { Repeat } from '../ui/icons';
import { useDesktop } from '../ui/media';
import { useOverflows } from '../ui/overflows';
import { Page, ResultTop } from '../practice/frame';
import { Result, ResultActions } from '../practice/result';
import type { UserRiff } from '../store/db';
import { RAMP } from './follow';
import { beatIn, countRow } from './count';
import { pitch } from './model';
import { WEAK, weakestBar, type Summary } from './session';
import { RiffLine } from './line';
import { Speed, Timing } from './resultStats';
import { TabStaff } from './tab';

/*
 * The chord drills' result frame with notes clean as the big
 * number, speed reached and timing as the extra row, and the heat drawn on the tab itself.
 */

export function RiffResult({ riff, sum, slipped, speed, last, best, onAgain, onLoop, onDone }: {
  riff: UserRiff;
  sum: Summary;
  /** Whether the mic heard other notes than the riff's. */
  slipped: boolean;
  speed: number;
  /** The previous session's notes clean and the best before this one, percent; absent on a first session. */
  last?: number;
  best?: number;
  onAgain: () => void;
  onLoop: (bar: number) => void;
  onDone: () => void;
}) {
  const desk = useDesktop();
  const [box, scrolls] = useOverflows();
  const first = last === undefined;
  const kind = first ? 'first' : best !== undefined && sum.cleanPct > best ? 'best' : 'normal';
  const weak = sum.heat.flatMap((h, i) => (h !== undefined && h < WEAK ? [i] : []));
  const weakNames = weak.flatMap((i) => { const n = riff.notes[i]; return n ? [`${pitch(n)} fret ${n.f}`] : []; }).join(', ');
  const weakBar = weakestBar(sum.heat, riff.notes.map((n) => n.t), riff.bar);
  const bars = Math.ceil(riff.slots / riff.bar);
  const bpm = Math.round((riff.bpm * speed) / 100 / beatIn(riff));
  const next = speed < RAMP.max ? Math.min(RAMP.max, speed + RAMP.step) : undefined;
  // Nothing clean is as often the mic or the tuning as the playing.
  const why = sum.cleanPct > 0 ? null : slipped ? 'The mic heard other notes. Check your tuning, then try one bar.' : 'The mic didn’t hear any notes. Play louder, or move closer to it.';
  const sr = [
    `${sum.cleanPct} percent of notes clean${kind === 'best' ? ', new best' : ''}.`,
    why,
    `Speed ${speed} percent.`,
    sum.spread !== null && `Timing within ${sum.spread} milliseconds.`,
    weak.length > 0 && `Weakest: ${weakNames}.`,
  ].filter(Boolean).join(' ');
  const staffLabel = weak.length ? `Per-note accuracy. Weakest: ${weakNames}` : 'Per-note accuracy';
  return (
    <Page>
      <ResultTop title={riff.name} onClose={onDone} />
      {/* A short window scrolls the result and its tab, so Again and Done never leave the screen. */}
      <div className={`has-scroller flex min-h-0 flex-col rounded-card mb-4 ${desk ? 'mt-auto' : 'mt-1 flex-1'}`}>
        <div ref={box} {...(scrolls && { tabIndex: 0, role: 'region', 'aria-label': 'Result' })} className="thin-scroll fade-more flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain rounded-card">
          <div className="flex shrink-0 grow flex-col">
            <Result kind={kind} value={sum.cleanPct} unit="%" last={last} best={best} sr={sr}
              extra={(
                <div className="flex w-full flex-col gap-4">
                  {why && <p className="mx-auto max-w-prose text-balance text-center text-callout font-semibold text-label" aria-hidden>{why}</p>}
                  <div className={`flex w-full ${desk ? 'justify-center gap-3' : 'gap-2'}`}><Speed pct={speed} bpm={bpm} next={next} big={desk} /><Timing spread={sum.spread} around={sum.around} big={desk} /></div>
                </div>
              )} />
            <section className={`mx-auto w-full rounded-panel bg-cell ${desk ? 'mt-2 max-w-275 px-6 pb-3 pt-4' : 'mt-3 shrink-0 px-3 pb-2 pt-3'}`} aria-label={staffLabel}>
              {desk ? <TabStaff notes={riff.notes} slots={riff.slots} bar={riff.bar} beat={riff.beat} counts={countRow(riff)} size="md" heat={sum.heat} label={staffLabel} />
                : <RiffLine notes={riff.notes} slots={riff.slots} bar={riff.bar} beat={riff.beat} heat={sum.heat} label={staffLabel} />}
              {weakBar !== null && bars > 1 && (
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button type="button" onClick={() => onLoop(weakBar)} className={`press flex h-11 items-center gap-2 rounded-full bg-cell2 px-4 font-semibold text-tint-text ${desk ? 'text-callout' : 'text-subhead'}`}><Repeat size={18} weight="bold" aria-hidden />Loop bar {weakBar + 1}</button>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
      <ResultActions onAgain={onAgain} onDone={onDone} />
    </Page>
  );
}
