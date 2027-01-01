/* Settings → Account → Your data: export and import practice as JSON, signed
   out too, and the diagnostics file for a bug report. */
import { useEffect, useRef, useState } from 'react';
import { reread } from '../account/session';
import type { DiagnosticsFile } from '../audio/diagnosticsFile';
import { daysIn, downloadPractice, exportPractice, ImportError, importPractice, parsePractice, shareOrDownload } from '../account/practiceFile';
import { appDb } from '../store/prefs';
import { Bug, Check, CircleNotch, DownloadSimple, Export, WarningCircle } from '../ui/icons';
import { InfoTip } from '../ui/InfoTip';
import { useDesktop } from '../ui/media';
import { Tile } from '../ui/Tile';
import { LeftoverRows } from './leftoverRows';
import { Group, Row } from './rows';

const ext = <span className="rounded-md bg-cell2 px-1.5 py-0.5 font-mono text-caption font-semibold text-label2 lg:text-footnote">.json</span>;

type RowId = 'export' | 'import' | 'log';
type Outcome = { row: RowId; tone: 'ok' | 'warn' | 'bad'; text: string } | { row: RowId; tone: 'busy' };
export function DataGroup() {
  const desk = useDesktop();
  const [out, setOut] = useState<Outcome | null>(null);
  const pick = useRef<HTMLInputElement>(null);
  const busy = out?.tone === 'busy';
  // The diagnostics file is built when the pane opens, not on the tap: iOS only opens the share sheet
  // while the tap's activation lasts, and reading and fitting several MB can outlast it.
  const log = useRef<{ at: Date; file: Promise<DiagnosticsFile | null>; ready?: DiagnosticsFile | null }>(null);
  const prepare = () => {
    const at = new Date();
    const next: NonNullable<typeof log.current> = { at, file: import('../audio/diagnosticsFile').then((m) => m.diagnosticsFile(at)) };
    next.file.then(
      (f) => (next.ready = f),
      () => undefined,
    );
    log.current = next;
  };
  useEffect(() => {
    // After the pane has drawn, so opening Account never waits on the build.
    const id = setTimeout(() => prepare(), 300);
    return () => clearTimeout(id);
  }, []);

  const runExport = async () => {
    setOut({ row: 'export', tone: 'busy' });
    try {
      const f = await exportPractice(await appDb());
      const days = daysIn(f);
      const practice = (['days', 'routines', 'songs', 'riffs', 'timings', 'history', 'lessons'] as const).some((s) => Object.keys(f.stores[s] ?? {}).length > 0);
      if (!practice) return setOut({ row: 'export', tone: 'warn', text: 'Nothing to export yet' });
      downloadPractice(f);
      setOut({ row: 'export', tone: 'ok', text: days > 0 ? `${days} ${days === 1 ? 'day' : 'days'}` : 'Exported' });
    } catch (err) {
      console.error('Export failed', err);
      setOut({ row: 'export', tone: 'bad', text: 'Couldn’t read your practice. Try again' });
    }
  };

  const runLog = async () => {
    if (!log.current) prepare();
    const built = log.current;
    if (!built) return;
    setOut({ row: 'log', tone: 'busy' });
    try {
      // Ready: share inside this tap. Still building: wait, and the share falls back to a download if refused.
      const file = built.ready !== undefined ? built.ready : await built.file;
      if (!file) return setOut({ row: 'log', tone: 'warn', text: 'Nothing to export yet' });
      const how = await shareOrDownload(file.json, `arpely-diagnostics-${built.at.toISOString().slice(0, 10)}.json`);
      // Saved, so the next file starts after it. Not marked only means the same sittings come again.
      if (how !== 'cancelled') await file.saved().catch((err: unknown) => console.warn('Diagnostics not marked as exported', err));
      setOut(how === 'cancelled' ? null : { row: 'log', tone: 'ok', text: 'Exported' });
    } catch (err) {
      console.error('Diagnostics export failed', err);
      setOut({ row: 'log', tone: 'bad', text: 'Couldn’t build the file. Try again' });
    } finally {
      prepare();
    }
  };

  const runImport = async (file: File) => {
    setOut({ row: 'import', tone: 'busy' });
    try {
      const { added, changed } = await importPractice(await appDb(), parsePractice(await file.text()));
      reread();
      setOut({ row: 'import', tone: 'ok', text: added > 0 ? `${added} ${added === 1 ? 'day' : 'days'} added` : changed > 0 ? 'Imported' : 'Up to date' });
    } catch (err) {
      if (!(err instanceof ImportError)) console.error('Import failed', err);
      setOut({ row: 'import', tone: 'bad', text: err instanceof ImportError ? err.message : 'Couldn’t save the import. Nothing changed' });
    }
  };

  const after = (row: RowId) => {
    if (out?.row !== row) return row === 'log' ? null : ext;
    if (out.tone === 'busy') return <CircleNotch size={18} weight="bold" className="animate-spin text-label2 motion-reduce:animate-none" aria-hidden />;
    if (out.tone === 'ok') {
      return (
        <span className="num fx-fade flex items-center gap-1.5 text-subhead font-semibold text-ok">
          <Check size={18} weight="bold" aria-hidden />
          {out.text}
        </span>
      );
    }
    return row === 'log' ? null : ext;
  };
  const problem = out && out.tone !== 'busy' && out.tone !== 'ok' ? out : null;

  return (
    <section aria-labelledby="acct-data">
      <h3 id="acct-data" tabIndex={-1} className={`outline-none mb-1.5 flex min-h-8 items-center text-footnote font-semibold tracking-wide text-label2 uppercase ${desk ? 'px-1 @3xl:sr-only' : 'mt-6 px-4'}`}>
        Your data
      </h3>
      <Group>
        <Row onClick={busy ? undefined : () => void runExport()} icon={<Tile hue="account"><Export size={19} weight="bold" /></Tile>} title="Export practice" after={after('export')} />
        <Row onClick={busy ? undefined : () => pick.current?.click()} icon={<Tile hue="account"><DownloadSimple size={19} weight="bold" /></Tile>} title="Import practice" after={after('import')} />
        <Row
          onClick={busy ? undefined : () => void runLog()}
          icon={<Tile hue="account"><Bug size={19} weight="bold" /></Tile>}
          title="Diagnostics"
          label={out?.row === 'log' && out.tone === 'ok' ? `Diagnostics, ${out.text}` : 'Export diagnostics'}
          after={after('log')}
          accessory={<InfoTip text="What the microphone heard and decided since your last export, never the audio. Send it with a bug report." />}
        />
        <LeftoverRows onError={(text) => setOut({ row: 'export', tone: 'bad', text })} onGone={() => document.getElementById('acct-data')?.focus()} />
      </Group>
      <input
        ref={pick}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void runImport(file);
        }}
      />
      <div aria-live="polite">
        {problem && (
          <p role={problem.tone === 'bad' ? 'alert' : undefined} className={`fx-fade mt-3 flex items-center gap-1.5 ${desk ? 'px-1' : 'px-4'} text-subhead font-medium ${problem.tone === 'bad' ? 'text-bad' : 'text-label2'}`}>
            <WarningCircle size={17} weight="fill" aria-hidden />
            {problem.text}
          </p>
        )}
      </div>
    </section>
  );
}
