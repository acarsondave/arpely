/**
 * The diagnostics file for a bug report: the newest stored sessions plus this visit's, the build and
 * engine that made them, the detector constants and a legend. Settings loads this module only when Account opens.
 */
import { DEFAULT_LISTENER, DEFAULT_VERIFY, STRING_MISSING_BELOW, STRING_WEAK_BELOW } from 'ear-engine';
import { FRAME_CAP, liveSession, SESSION_GAP_MS, sittingExported, STRUM_CAP } from './diagnostics';
import { LEGEND } from './diagnosticsLegend';
import { loadSessions, markExported, MAX_BYTES, STORE_BYTES, type StoredSession } from './diagnosticsStore';

function pct(sorted: number[], p: number) {
  return sorted.length ? (sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0) / 10 : null;
}

/** `w` values per frame; files from before the onset column have 4. */
function noiseOf(data: number[], w = 4) {
  const floor: number[] = [];
  const rms: number[] = [];
  for (let i = 0; i < data.length; i += w) {
    rms.push(data[i + 1] ?? 0);
    floor.push(data[i + 2] ?? 0);
  }
  floor.sort((a, b) => a - b);
  rms.sort((a, b) => a - b);
  return { floorDb: { min: pct(floor, 0), p50: pct(floor, 0.5), p90: pct(floor, 0.9), max: pct(floor, 1) }, rmsDb: { p10: pct(rms, 0.1), p50: pct(rms, 0.5), p90: pct(rms, 0.9) } };
}

type FileDrill = { frames: { hopMs: number; w?: number; dropped: number; data: number[] }; strums: unknown[]; strumsDropped: number; noise?: ReturnType<typeof noiseOf> };
type FileSession = { id: number; start: number; end: number | null; drills: FileDrill[]; truncated?: string[] };

/** Drops the oldest sessions' frames, then their strums, until the file fits `max` bytes. `cut`: the sessions that lost any. */
export function fit(file: { sessions: FileSession[] }, max = STORE_BYTES): { json: string; cut: Set<FileSession> } {
  const cut = new Set<FileSession>();
  let json = JSON.stringify(file);
  for (const what of ['frames', 'strums'] as const) {
    for (const s of file.sessions) {
      if (json.length <= max) return { json, cut };
      if (!s.drills.some((d) => (what === 'frames' ? d.frames.data : d.strums).length)) continue;
      cut.add(s);
      for (const d of s.drills) {
        if (what === 'frames') d.frames = { ...d.frames, dropped: d.frames.dropped + d.frames.data.length / (d.frames.w ?? 4), data: [] };
        else {
          d.strumsDropped += d.strums.length;
          d.strums = [];
        }
      }
      if (!s.truncated?.includes(what)) (s.truncated ??= []).push(what);
      json = JSON.stringify(file);
    }
  }
  return { json, cut };
}

/** A stored row this version can read; anything else is skipped so one bad row can't sink the export. */
function usable(s: StoredSession): boolean {
  const drills = s.drills;
  const ok = Array.isArray(drills) && drills.every((d) => Array.isArray((d as { frames?: { data?: unknown } })?.frames?.data) && Array.isArray((d as { strums?: unknown }).strums));
  if (!ok) console.warn('Diagnostics: skipped an unreadable stored session', s.id);
  return ok;
}

/** `saved`: call it once the file is really saved. The next one starts after it. */
export type DiagnosticsFile = { json: string; saved: () => Promise<void> };

/**
 * Everything since the last saved file as a file for a bug report, or null when no drill has been recorded. With
 * nothing new it is the last file's sittings again, for one that was lost on its way.
 */
export async function diagnosticsFile(now: Date): Promise<DiagnosticsFile | null> {
  // Written first, so the stored copy is current; the same snapshot goes into the file.
  const live = await liveSession();
  let stored: StoredSession[] = [];
  try {
    stored = await loadSessions();
  } catch (err) {
    // Unreadable storage still leaves this visit's session to export.
    console.warn('Diagnostics storage unreadable', err);
  }
  const byId = new Map(stored.filter(usable).map((s) => [s.id, s]));
  if (live) byId.set(live.id, live);
  const all = [...byId.values()].sort((a, b) => a.id - b.id);
  const fresh = all.filter((s) => !s.exported);
  const taken = fresh.length ? fresh : all;
  const sessions = taken.map((s) => {
    const fs = { ...s } as unknown as FileSession & { bytes?: number; last?: number; exported?: number };
    // A sitting from an earlier visit ended at its last activity.
    if (fs.end === null && s.id !== live?.id) fs.end = fs.last ?? null;
    delete fs.bytes;
    delete fs.last;
    delete fs.exported;
    return { ...fs, drills: fs.drills.map((d) => ({ ...d, noise: noiseOf(d.frames.data, d.frames.w) })) };
  });
  if (!sessions.some((s) => s.drills.length)) return null;
  const file = {
    kind: 'arpely-diagnostics',
    version: 1,
    exportedAt: now.toISOString(),
    build: __ARPELY_BUILD__,
    userAgent: navigator.userAgent,
    constants: { listener: DEFAULT_LISTENER, verify: DEFAULT_VERIFY, stringMissingBelow: STRING_MISSING_BELOW, stringWeakBelow: STRING_WEAK_BELOW, sessionGapMs: SESSION_GAP_MS, frameCap: FRAME_CAP, strumCap: STRUM_CAP, maxBytes: MAX_BYTES, storeBytes: STORE_BYTES },
    legend: LEGEND,
    sessions,
  };
  const { json, cut } = fit(file);
  // A sitting cut short to fit isn't in the file whole: it stays for the next one.
  const whole = taken.filter((_, i) => sessions[i] && !cut.has(sessions[i]));
  const saved = async () => {
    // The last file over again: nothing in it is newly saved.
    if (!fresh.length) return;
    if (live && whole.includes(live)) sittingExported(live.id, live.last ?? 0, now.getTime());
    await markExported(whole, now.getTime());
  };
  return { json, saved };
}
