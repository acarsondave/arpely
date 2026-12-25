import { lessonUrl } from '../plan/lessons';
import { buttonClass } from '../ui/Button';
import { ArrowDown, CheckCircle, Circle, HandPalm, MapPin, PlayCircle } from '../ui/icons';
import { GATE } from './awards';
import type { JourneyModule, Skill } from './journey';
import { SkGlyph } from './SkGlyph';

/** The measured bar's scale: a little past the gate, so a pass reads as past the tick. */
const SCALE = 36;

/** The number a skill shows: chords heard of the module's, or the best changes a minute (with the gate while short of it). */
function Value({ k }: { k: Skill }) {
  if (k.have === undefined || k.state === 'todo' || k.state === 'claimed') return null;
  const short = k.kind === 'pair' ? k.have < GATE : k.have < (k.need ?? 0);
  return (
    <span className="num shrink-0 text-right text-callout font-semibold">
      {k.have}
      {(short || k.kind === 'shapes') && <span className="text-label2">/{k.need}</span>}
    </span>
  );
}

function Legend({ desk }: { desk: boolean }) {
  const icon = desk ? 15 : 14;
  return (
    <div className={`flex flex-wrap text-footnote text-label2 ${desk ? 'mt-4 gap-x-5 gap-y-1 [&>span]:gap-1.5' : 'mt-3 gap-x-4 gap-y-1'}`} aria-hidden>
      <span className="flex items-center gap-1"><CheckCircle size={icon} weight="fill" className="text-ok" />solid</span>
      <span className="flex items-center gap-1">{desk ? <span className="grid size-3.75 place-items-center rounded-full bg-[color-mix(in_oklab,var(--tint)_20%,transparent)] text-tint-text"><ArrowDown size={10} weight="bold" /></span> : <ArrowDown size={icon - 1} weight="bold" className="text-tint-text" />}lapsed</span>
      <span className="flex items-center gap-1"><HandPalm size={icon - 1} weight="fill" />your word</span>
      <span className="flex items-center gap-1"><Circle size={icon - 1} weight="bold" />not yet</span>
      {desk && <span className="flex items-center gap-1.5"><span className="h-3 w-0.5 rounded-full bg-label" />gate, {GATE} a minute</span>}
    </div>
  );
}

export function ModuleDetail({ m, desk, className = '' }: { m: JourneyModule; desk: boolean; className?: string }) {
  const now = m.state === 'now';
  return (
    <section aria-label={`Module ${m.n}`} className={`${desk ? 'rounded-card p-6' : 'rounded-panel p-5'} bg-cell card-edge ${className}`}>
      <div className={`flex items-start justify-between ${desk ? 'mb-4 gap-4' : 'mb-3 gap-3'}`}>
        <div className="min-w-0">
          <div className={`flex items-center gap-1.5 font-semibold ${desk ? 'text-subhead' : 'text-footnote'} ${now ? 'text-tint-text' : 'text-label2'}`}>
            {now && <MapPin size={desk ? 16 : 15} weight="fill" aria-hidden />}
            <span className="num">Module {m.n}</span>
            {now && <span className="sr-only">, you are here</span>}
          </div>
          <h2 tabIndex={-1} className={`font-bold tracking-tight outline-none ${desk ? 'mt-0.5 text-title1' : 'text-title3'}`}>{m.title}</h2>
        </div>
        <a href={lessonUrl(m.n)} target="_blank" rel="noopener noreferrer" className={`${buttonClass('primary', false, 'desk', true)} shrink-0 ${desk ? '' : 'gap-1.5! px-4!'}`}>
          <PlayCircle size={20} weight="fill" aria-hidden />Lesson<span className="sr-only"> for module {m.n}, on justinguitar.com, opens in a new tab</span>
        </a>
      </div>
      <ul className={desk ? 'divide-y divide-sep/70' : '[&>*+*]:shadow-[0_-.5px_0_var(--sep)]'}>
        {m.skills.map((k) => (
          <li
            key={k.title}
            className={desk ? 'grid min-h-14 grid-cols-[--spacing(7)_minmax(0,1fr)_auto] items-center gap-x-3.5 xl:grid-cols-[--spacing(7)_minmax(0,1fr)_minmax(--spacing(35),--spacing(55))_--spacing(18)]' : 'flex min-h-12 items-center gap-3'}
          >
            <SkGlyph k={k} />
            <span className={`min-w-0 truncate ${desk ? 'text-body' : 'flex-1 text-callout'} ${k.state === 'todo' ? 'text-label2' : ''}`}>{k.title}</span>
            {desk && (
              <span className="relative hidden h-2 rounded-full bg-cell2 xl:block" aria-hidden>
                {k.kind === 'pair' && k.have !== undefined && (
                  <>
                    <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(Math.min(k.have, SCALE) / SCALE) * 100}%`, background: k.have >= GATE && k.state !== 'lapsed' ? 'var(--ok)' : 'color-mix(in oklab, var(--label2) 70%, transparent)' }} />
                    <span className="absolute -inset-y-1.5 w-0.5 rounded-full bg-label" style={{ left: `${(GATE / SCALE) * 100}%` }} />
                  </>
                )}
              </span>
            )}
            {desk ? <span className="text-right"><Value k={k} /></span> : <Value k={k} />}
          </li>
        ))}
      </ul>
      <Legend desk={desk} />
    </section>
  );
}
