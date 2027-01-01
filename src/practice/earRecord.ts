import { useEffect } from 'react';
import { useDrillRecord } from '../audio/drillRecord';
import type { Part } from '../ear/path';

/* One part of ear training in the diagnostics: what it asked, what it made of the answers, and every note the microphone held (audio/earListener.ts). */

const SHOWN = ['n', 'phase', 'phrase', 'at', 'there', 'hint', 'fretsOff', 'last', 'gut', 'answer', 'verdict'];

/** An exercise's state in one line: what the screen goes by, without what is only for show. */
export function stageLine(state: object): string {
  const s = state as Record<string, unknown>;
  const q = s.question as { rootMidi: number; nextMidi: number } | undefined;
  const said = SHOWN.filter((k) => s[k] !== null && s[k] !== undefined).map((k) => `${k} ${typeof s[k] === 'object' ? JSON.stringify(s[k]) : String(s[k])}`);
  return [...said, ...(q ? [`asks ${q.rootMidi}-${q.nextMidi}`] : [])].join(', ');
}

/** The part's recorder: open from its first sound until it is left, across its pauses. */
export function useEarRecord(part: Part, quiet: boolean, paused: boolean) {
  const key = `ear|${part.kind}`;
  const record = useDrillRecord(key, 0, false);
  useEffect(() => {
    if (paused) return;
    const log = record.start(() => ({ kind: 'ear', targets: [], pool: [], capo: null, settings: { ...part, quiet } }), { key, epoch: 0 });
    return () => log.mark('stop');
  }, [paused, record, key, part, quiet]);
  return record;
}
