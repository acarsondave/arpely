import { Component, useState, type ErrorInfo, type ReactNode } from 'react';
import { buttonClass } from '../ui/Button';
import { ArrowClockwise, CaretDown, Check, Copy } from '../ui/icons';
import { InfoTip } from '../ui/InfoTip';
import { Logo } from '../ui/Logo';
import { useDesktop } from '../ui/media';

/** The report a reader pastes into a bug: the error, where it came from, and the page it hit on. */
export function crashReport(error: unknown, componentStack = '', where = location.pathname + location.search): string {
  const head = error instanceof Error ? `${error.name}: ${error.message}` : `Thrown: ${String(error)}`;
  // The first frames are enough to place it; the whole stack is noise in a bug report.
  const frames = (error instanceof Error ? (error.stack ?? '') : '')
    .split('\n')
    .filter((l) => l.trim().startsWith('at ') || l.includes('@'))
    .slice(0, 4)
    .map((l) => l.trim());
  const comp = componentStack.split('\n').map((l) => l.trim()).filter(Boolean)[0];
  return [head, ...frames, ...(comp ? [`in ${comp.replace(/^at /, '')}`] : []), `page ${where}`].join('\n');
}

/** A8: the whole app failed to render. Practice is written as it happens, so nothing before this is lost. */
export function CrashScreen({ report }: { report: string }) {
  const desk = useDesktop();
  const [details, setDetails] = useState(false);
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copyReport = () => {
    // Clipboard access is refused outside a secure context or without focus; say so rather than pretend.
    if (!navigator.clipboard?.writeText) {
      setCopy('failed');
      return;
    }
    navigator.clipboard.writeText(report).then(
      () => setCopy('copied'),
      () => setCopy('failed'),
    );
  };
  return (
    <div role="alert" className={`flex h-full flex-col items-center justify-center overflow-y-auto bg-canvas text-label ${desk ? 'px-8 py-10' : 'px-6'}`}>
      <div className={`flex w-full flex-col items-center text-center ${desk ? 'max-w-140' : 'max-w-105'}`}>
        <Logo size={desk ? 120 : 88} broken />
        <h1 className={`font-bold tracking-tight ${desk ? 'mt-6 text-title1' : 'mt-5 text-title2'}`}>Arpely hit a snag</h1>
        <p className={`mt-1 flex items-center gap-1 text-label2 ${desk ? 'text-callout' : 'text-subhead'}`}>
          Your practice is saved on this device
          <InfoTip text="Results are written as you go, so nothing before this moment is lost. Try to continue reloads the app." />
        </p>
        <div className={`flex w-full flex-col items-center gap-2.5 ${desk ? 'mt-8' : 'mt-6'}`}>
          {/* Focused on arrival, so Enter continues on desktop without a key handler that needs the app. */}
          <button type="button" autoFocus onClick={() => location.reload()} className={`${buttonClass()} ${desk ? 'min-w-64' : 'w-full'}`}>
            <ArrowClockwise size={18} weight="bold" aria-hidden />
            Try to continue
          </button>
          <button
            type="button"
            aria-expanded={details}
            onClick={() => setDetails((d) => !d)}
            className="hover-fill flex h-11 items-center justify-center gap-1 rounded-full px-4 text-subhead font-semibold text-label2"
          >
            Details
            <CaretDown size={14} weight="bold" className={`transition-transform duration-(--dur-fast) ${details ? 'rotate-180' : ''}`} aria-hidden />
          </button>
        </div>
        {details && (
          <div className="fx-fade mt-1 w-full rounded-card bg-cell p-1.5 text-left">
            <pre className={`overflow-auto px-3 pt-2.5 pb-2 font-mono text-footnote leading-relaxed break-words whitespace-pre-wrap text-label2 ${desk ? 'max-h-48' : 'max-h-32'}`}>
              {report}
            </pre>
            <button
              type="button"
              onClick={copyReport}
              aria-live="polite"
              className="press hover-fill flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-cell2 text-subhead font-semibold text-tint-text"
            >
              {copy === 'copied' ? (
                <>
                  <Check size={18} weight="bold" className="text-ok" aria-hidden />
                  Copied
                </>
              ) : copy === 'failed' ? (
                'Couldn’t copy. Select the text above'
              ) : (
                <>
                  <Copy size={18} aria-hidden />
                  Copy for a bug report
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Catches a render error anywhere below, logs it, and shows the crash screen instead of a blank page. */
export class CrashBoundary extends Component<{ children: ReactNode }, { report: string | null }> {
  state = { report: null as string | null };

  static getDerivedStateFromError(error: unknown) {
    return { report: crashReport(error) };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('Arpely crashed', error, info.componentStack);
    this.setState({ report: crashReport(error, info.componentStack ?? '') });
  }

  render() {
    return this.state.report === null ? this.props.children : <CrashScreen report={this.state.report} />;
  }
}
