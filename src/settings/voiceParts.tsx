/* What the Voice row and the list it opens both show of a voice: how its save is going. */
import { mb, type VOICES, type VoiceState } from '../app/coachVoices';
import { ArrowClockwise, DownloadSimple } from '../ui/icons';

export type Voice = (typeof VOICES)[number];
const ERROR: Record<Extract<VoiceState, { status: 'error' }>['why'], string> = { offline: 'Offline', full: 'No space', failed: 'Not saved' };

/** What a screen reader hears about the voice last tapped: each step of its save, not every megabyte. */
export function spoken(v: Voice | undefined, s: VoiceState | undefined, inUse: string | null, removed: boolean) {
  if (!v || !s) return '';
  if (removed && s.status === 'none') return `${v.name} removed`;
  if (s.status === 'saving') return `Saving ${v.name}`;
  if (s.status === 'error') return `Couldn’t save ${v.name}: ${ERROR[s.why].toLowerCase()}`;
  return inUse === v.id ? `${v.name} is the coach’s voice` : '';
}

/** The arc a save starts from, so a ring at 0% reads as started rather than idle. */
const FIRST_ARC = 4;

/** A save's progress as a ring. */
export function Saving({ got, of }: { got: number; of: number }) {
  const pct = Math.max(FIRST_ARC, Math.min(100, (got / Math.max(1, of)) * 100));
  return (
    <svg viewBox="0 0 20 20" width={18} height={18} aria-hidden className="shrink-0 -rotate-90 text-tint-text">
      <circle cx={10} cy={10} r={8} fill="none" stroke="var(--sep)" strokeWidth={2} />
      <circle cx={10} cy={10} r={8} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" pathLength={100} strokeDasharray={100} strokeDashoffset={100 - pct} className="save-arc" />
    </svg>
  );
}

/** The end of a voice's row: what picking it costs, or how its save is going. Nothing once it's on this device. */
export function Storage({ v, s }: { v: Voice; s: VoiceState | undefined }) {
  if (!s || s.status === 'app' || s.status === 'saved') return <span className="sr-only">On this device</span>;
  const error = s.status === 'error';
  return (
    <span className={`num ms-auto flex shrink-0 items-center gap-2 pe-3 text-footnote ${error ? 'text-bad-text' : 'text-label2'}`}>
      {s.status === 'saving' ? `${mb(s.got)} of ${mb(s.of)} MB` : error ? ERROR[s.why] : `${mb(v.bytes)} MB`}
      {error && <span className="sr-only">, tap to retry</span>}
      <span className="grid size-5 place-items-center">
        {s.status === 'saving' ? <Saving got={s.got} of={s.of} /> : error ? <ArrowClockwise size={18} weight="bold" aria-hidden /> : <DownloadSimple size={18} aria-hidden />}
      </span>
    </span>
  );
}
