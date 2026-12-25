import { MicrophoneSlash } from '../ui/icons';

/** What the mic isn't giving the drill, or the string to fix. Hidden from screen readers: the live region already says it. */
export function StatusLine({ status, micLive }: { status: string | null; micLive: boolean }) {
  return (
    <p aria-hidden className="flex items-center justify-center gap-2 text-center text-callout font-semibold text-label2">
      {!micLive && <MicrophoneSlash size={20} weight="bold" className="shrink-0 text-bad" aria-hidden />}
      <span className="min-w-0 truncate">{status ?? 'Can’t hear you'}</span>
    </p>
  );
}
