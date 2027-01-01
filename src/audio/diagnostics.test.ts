import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { summarize } from '../../scripts/diagnostics/summary.mjs';
import { ChordCounter } from './changes';
import { ChordHearer } from './chordHearer';
import { RATE, strum } from './strumTone.fixture';

const BLOCK = 512;

beforeEach(() => {
  // A fresh device: a new database and a fresh recorder with no session open.
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.resetModules();
});
afterEach(() => vi.useRealTimers());

const load = async () => ({ ...(await import('./diagnostics')), ...(await import('./diagnosticsFile')) });
const mic = { sampleRate: RATE, device: 'Test mic', settings: { echoCancellation: false } };
const spec = (epoch = 0) => ({ kind: 'chords' as const, mode: 'changes' as const, targets: ['G'], pool: ['G'], capo: null, epoch, mic: null, settings: {} });
const exported = async () => JSON.parse((await (await load()).diagnosticsFile(new Date()))?.json ?? 'null');

/** Plays `chords` into a changes drill the way useChordDrill wires it. */
async function drill(ring: string[], chords: string[]) {
  const { beginDrill } = await load();
  const hearer = new ChordHearer(ring);
  const counter = new ChordCounter(ring);
  const log = beginDrill({ kind: 'chords', mode: 'changes', targets: ring, pool: hearer.names, capo: null, epoch: 0, mic, settings: {} });
  log.mark('step', 0);
  for (const name of chords) {
    const audio = strum(name);
    for (let i = 0; i < audio.length; i += BLOCK) {
      const block = audio.subarray(i, i + BLOCK);
      const before = hearer.strikes;
      const heard = hearer.hear(block, RATE);
      log.block(block, RATE, hearer.takeLevel(), hearer.strikes !== before, heard.length > 0);
      for (const u of hearer.unsettled) log.strum(u, counter.target, 'unsettled');
      for (const h of heard) {
        const target = counter.target;
        log.strum(h, target, counter.hear(h));
      }
    }
  }
  log.end('finish');
}

describe('diagnostics', () => {
  it('exports every candidate verdict of a synthetic drill, and the summary reads it', async () => {
    await drill(['G', 'C'], ['G', 'C', 'G']);
    const file = await exported();
    expect(file).toMatchObject({ kind: 'arpely-diagnostics', version: 1, build: { sha: expect.any(String), engine: expect.any(String) }, constants: { listener: expect.any(Object), verify: expect.any(Object) } });
    expect(Object.keys(file.legend)).toEqual(expect.arrayContaining(['strum', 'candidate', 'frames', 'noise']));
    const [d] = file.sessions[0].drills;
    expect(d).toMatchObject({ kind: 'chords', targets: ['G', 'C'], mic, marks: expect.arrayContaining([[expect.any(Number), 'step', 0], [expect.any(Number), 'end', 'finish']]) });
    // Each strum carries a verdict for every chord listened for, not only the winner.
    for (const s of d.strums) expect(s.c.map((c: unknown[]) => c[0])).toEqual(['G', 'C']);
    expect(d.frames.w).toBe(5);
    expect(d.frames.data.length % 5).toBe(0);
    // The onset column reads the detector: a strummed take crosses its threshold (100) at least once.
    expect(Math.max(...d.frames.data.filter((_: number, i: number) => i % 5 === 3))).toBeGreaterThanOrEqual(100);
    expect(d.frames.data.length).toBeGreaterThan(0);
    expect(d.noise.floorDb.p50).toEqual(expect.any(Number));

    const text = summarize(file).join('\n');
    expect(text).toContain('chords changes G-C');
    // A synthetic strum isn't a guitar, so the engine may decline it; the summary must count exactly what the file holds.
    const n = (rows: { n?: number }[]) => rows.reduce((a, r) => a + (r.n ?? 1), 0);
    const strikes = d.strums.filter((s: { src: string; call: string }) => s.src === 'strike' && s.call !== 'unsettled');
    expect(strikes.length).toBeGreaterThanOrEqual(3);
    // chords-5's listener hears a second onset in this fixture's strum; it comes back as the chord just credited, a repeat.
    expect(strikes.every((s: { heard: string | null; target: string; call: string }) => s.heard === null || s.heard === s.target || s.call === 'repeat')).toBe(true);
    expect(text).toContain(`strums ${n(d.strums)}: `);
    const heard = n(strikes.filter((s: { heard: string | null }) => s.heard));
    expect(text).toMatch(heard ? /asked -> heard \(strikes\): .*G -> G/ : new RegExp(`asked -> heard \\(strikes\\): G -> none ${n(strikes)}`));
  }, 30_000);

  it('keeps the newest thirty sessions, within the space for all of them, and drops exported ones first', async () => {
    const { saveSession, loadSessions, STORE_BYTES } = await import('./diagnosticsStore');
    const ids = async () => (await loadSessions()).map((s) => s.id).sort((a, b) => a - b);
    for (let id = 1; id <= 32; id++) await saveSession({ id, bytes: 10, drills: [], ...(id === 20 && { exported: 1 }) });
    expect(await ids()).toEqual([...Array(33).keys()].filter((id) => id > 1 && id !== 20));
    await saveSession({ id: 40, bytes: STORE_BYTES - 20, drills: [] });
    expect(await ids()).toEqual([31, 32, 40]);
  });

  it('never grows past its caps, however long a drill runs, and folds a long ring', async () => {
    const { beginDrill, FRAME_CAP, FRAME_W } = await load();
    const log = beginDrill(spec());
    const block = new Float32Array(BLOCK).fill(0.01);
    const started = performance.now();
    // About twenty minutes of input, a strike every 20 blocks and three sustain checks between them.
    for (let i = 0; i < 50_000; i++) {
      log.block(block, RATE, { floor: 0.001, onset: 0.5 }, false, false);
      if (i % 20 === 0) log.strum({ at: i, chord: 'G', source: 'strike' }, 'G', 'clean');
      else if (i % 5 === 0) log.strum({ at: i, chord: 'G', source: 'sustain' }, 'G', 'ignored');
    }
    for (let i = 0; i < 2000; i++) log.event({ kind: 'timing', bpm: 80, offsetMs: 0, scoredMs: 0 });
    expect(performance.now() - started).toBeLessThan(2000);
    const d = (await exported()).sessions[0].drills[0];
    // Each strike's sustains fold into one row, so the window still holds 750 strikes.
    expect(d.strums).toHaveLength(1500);
    expect(d.strums.filter((s: { src: string }) => s.src === 'strike')).toHaveLength(750);
    expect(d.strums[1]).toMatchObject({ src: 'sustain', n: 3 });
    // 10,000 strums fold into 5,000 rows; the oldest 3,500 rows held 7,000 of them.
    expect(d.strumsDropped).toBe(7000);
    expect(d.eventsDropped).toBe(500);
    expect(d.frames.data.length / FRAME_W).toBe(FRAME_CAP);
    expect(d.frames.dropped).toBeGreaterThan(0);
  });

  it('keeps a long sitting inside the budget, shedding the oldest drills first', async () => {
    const { beginDrill, FRAME_W } = await load();
    const { loadSessions, MAX_BYTES } = await import('./diagnosticsStore');
    const hop = new Float32Array(882).fill(0.01);
    // Ten drills, each with a full five-minute trace: past the 3 MB budget together.
    for (let n = 0; n < 10; n++) {
      const log = beginDrill(spec(n));
      for (let i = 0; i < 15_000; i++) log.block(hop, RATE, { floor: 0.001, onset: 0.5 }, false, false);
      log.end('again');
    }
    const s = (await exported()).sessions[0];
    const [stored] = await loadSessions();
    expect(stored?.bytes).toBeLessThanOrEqual(MAX_BYTES);
    expect(s.truncated).toContain('frames');
    expect(s.drills[0].frames.data).toHaveLength(0);
    expect(s.drills[0].frames.dropped).toBe(15_000);
    expect(s.drills[9].frames.data).toHaveLength(15_000 * FRAME_W);
  }, 30_000);

  it('fits the file by dropping the oldest sessions’ frames first, then strums', async () => {
    const { fit } = await load();
    const drill = () => ({ frames: { hopMs: 20, dropped: 0, data: Array<number>(4000).fill(1) }, strums: Array(200).fill({ t: 1 }), strumsDropped: 0 });
    const file = () => ({ sessions: [1, 2].map((id) => ({ id, start: id, end: id, drills: [drill()] })) });
    const out = JSON.parse(fit(file(), JSON.stringify(file()).length - 100).json);
    expect(out.sessions[0]).toMatchObject({ truncated: ['frames'], drills: [{ frames: { dropped: 1000, data: [] } }] });
    expect(out.sessions[1].drills[0].frames.data).toHaveLength(4000);
    const tight = JSON.parse(fit(file(), 2000).json);
    expect(tight.sessions[0]).toMatchObject({ truncated: ['frames', 'strums'], drills: [{ strums: [], strumsDropped: 200 }] });
  });

  it('starts a new session after two minutes without a drill', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(0);
    const { beginDrill, SESSION_GAP_MS } = await load();
    beginDrill(spec(0)).end('finish');
    vi.setSystemTime(SESSION_GAP_MS);
    beginDrill(spec(1)).end('finish');
    vi.setSystemTime(2 * SESSION_GAP_MS + 1);
    beginDrill(spec(2)).end('finish');
    const file = await exported();
    expect(file.sessions.map((s: { drills: unknown[] }) => s.drills.length)).toEqual([2, 1]);
    expect(file.sessions[0].end).toBe(SESSION_GAP_MS);
  });

  it('ends a take as finish on the result screen, again on Again and leave on exit, across a pause', async () => {
    const { takeRecorder } = await import('./drillRecord');
    const mics = [mic, { ...mic, device: 'Headset' }];
    const rec = takeRecorder(() => mics.shift() ?? null);
    const a = { key: 'G|0', epoch: 0 };
    const first = rec.start(() => spec(), a);
    rec.close({ ...a, over: false });
    // A pause and resume keeps the record and notes the new mic.
    expect(rec.start(() => spec(), a)).toBe(first);
    rec.close({ ...a, over: true });
    expect(rec.log).toBeNull();
    rec.start(() => spec(), { key: 'G|1', epoch: 1 });
    rec.close({ key: 'G|2', epoch: 2, over: false });
    rec.start(() => spec(), { key: 'G|2', epoch: 2 });
    rec.close(null);
    const drills = (await exported()).sessions[0].drills;
    expect(drills.map((d: { marks: unknown[][] }) => d.marks.filter((m) => m[1] === 'end').map((m) => m[2]))).toEqual([['finish'], ['again'], ['leave']]);
    expect(drills[0].marks).toContainEqual([expect.any(Number), 'mic', expect.objectContaining({ device: 'Headset' })]);
  });

  it('marks no mic switch when only the reported latency drifts', async () => {
    const { beginDrill } = await load();
    const log = beginDrill({ ...spec(), mic: { ...mic, settings: { ...mic.settings, latency: 0.01 } } });
    log.mic({ ...mic, settings: { ...mic.settings, latency: 0.012 } });
    log.mic({ ...mic, device: 'Headset', settings: { ...mic.settings, latency: 0.012 } });
    log.end('finish');
    const marks = (await exported()).sessions[0].drills[0].marks.filter((m: unknown[]) => m[1] === 'mic');
    expect(marks).toEqual([[expect.any(Number), 'mic', expect.objectContaining({ device: 'Headset' })]]);
  });

  it('has nothing to export before a drill', async () => {
    const { diagnosticsFile } = await load();
    expect(await diagnosticsFile(new Date())).toBeNull();
  });
});
