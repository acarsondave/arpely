import { IN_TIME_MS } from '../audio/groove';
import { grooveOf } from '../audio/strumTiming';
import { Metronome } from '../ui/icons';
import { counted } from './frame';

/** How far either side of the click the groove rail reaches, in ms: a strum further off sits on its edge. */
const RAIL_MS = 60;
/** The rail shows the latest strums only: a minute's worth would pile into one smear. */
const RAIL_DOTS = 14;

/**
 * Where the strums land against the click: the centre line is the click, each strum a dot (ahead to the
 * left, behind to the right), the band the in-time window, the bar under the dots their average.
 */
export function GrooveRail({ hits, big = false }: { hits: readonly number[]; big?: boolean }) {
  // Inset by the corner radius a side, so a mark at the very edge stays whole and clear of the card's round corners.
  const x = (ms: number) => {
    const at = (Math.max(-RAIL_MS, Math.min(RAIL_MS, ms)) / RAIL_MS + 1) / 2;
    return `calc(var(--radius-card) + (100% - 2 * var(--radius-card)) * ${at})`;
  };
  const empty = hits.length === 0;
  const shown = hits.slice(-RAIL_DOTS);
  // Strums keep their place in the take, so a dot keeps its key and row as older ones scroll off.
  const offset = hits.length - shown.length;
  const { mean } = grooveOf(shown);
  return (
    <div className="w-full" role="img" aria-label={empty ? 'No strums heard yet' : `Strums land ${counted(Math.abs(Math.round(mean)), 'millisecond')} ${mean < 0 ? 'ahead of' : 'behind'} the click on average`}>
      <div className={`relative rounded-card bg-cell card-edge ${big ? 'h-28' : 'h-20 flat-phone:h-14'}`}>
        <div className="absolute inset-y-2 rounded-xl bg-ok/12" style={{ left: x(-IN_TIME_MS), right: x(-IN_TIME_MS) }} />
        <div className="absolute inset-y-2 left-1/2 w-0.5 -translate-x-1/2 rounded-full bg-label2" />
        {shown.map((h, i) => (
          // Rows by index spread the dots so a run of in-time strums doesn't stack into one.
          <span key={offset + i} className={`absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full ${Math.abs(h) <= IN_TIME_MS ? 'bg-ok' : 'bg-tint'} ${i === shown.length - 1 ? 'fx-pop ring-4 ring-ok/25' : ''}`} style={{ left: x(h), top: `${28 + (((offset + i) * 37) % 5) * 11}%`, opacity: 0.45 + (i / shown.length) * 0.55 }} />
        ))}
        {!empty && <span className="absolute bottom-1.5 flat-phone:bottom-1 h-1 w-6 -translate-x-1/2 rounded-full bg-label" style={{ left: x(mean) }} />}
        {empty && <Metronome size={big ? 30 : 24} weight="bold" className="absolute top-1/2 left-1/2 translate-x-4 -translate-y-1/2 text-label3-graphic" aria-hidden />}
      </div>
      <div className="mt-1.5 flex justify-between text-footnote text-label2" aria-hidden>
        <span>Ahead</span>
        <span>Behind</span>
      </div>
    </div>
  );
}
