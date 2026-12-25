import { describe, expect, it } from 'vitest';
import type { StrumEvidence } from 'ear-engine';
import { ChordHearer, type Heard } from './chordHearer';
import { plucked } from './pluckTone.fixture';
import { RATE, strum } from './strumTone.fixture';

const BLOCK = 1024;

function hear(h: ChordHearer, audio: Float32Array) {
  const heard: string[] = [];
  for (let i = 0; i < audio.length; i += BLOCK) for (const x of h.hear(audio.subarray(i, i + BLOCK), RATE)) if (x.chord) heard.push(x.chord);
  return heard;
}

const CANDIDATES = ['E', 'A', 'D', 'G', 'C', 'Em', 'Am', 'Dm'];

// Frets low E to high e, -1 muted.
const D = [-1, -1, 0, 2, 3, 2];
const DM = [-1, -1, 0, 2, 3, 1];
const SEEDS = [11, 12, 13, 14, 15, 16];
/** For claims about how often: six takes swing with any change to the engine. */
const MANY = Array.from({ length: 20 }, (_, i) => 11 + i);

/** The first strike of one plucked take of `grip`, heard with `ring` first among the candidates, as chordDrill builds them. */
function first(ring: string[], grip: number[], cents: Record<number, number>, seed: number, capo = 0): Heard | undefined {
  const h = new ChordHearer([...ring, ...CANDIDATES.filter((c) => !ring.includes(c))], capo);
  const audio = plucked(grip, 1, cents, 1.6, seed);
  for (let i = 0; i < audio.length; i += BLOCK) for (const x of h.hear(audio.subarray(i, i + BLOCK), RATE)) if (x.source === 'strike') return x;
  return undefined;
}
const credited = (ring: string[], grip: number[], cents: Record<number, number> = {}) => SEEDS.map((s) => first(ring, grip, cents, s)?.chord ?? null);

describe('ChordHearer', { timeout: 30_000 }, () => { // Each take is synthesised, then heard in full. The largest test needs 26 of them: 4 to 11 s on a busy VPS.
  it('hears nothing in silence', () => {
    expect(hear(new ChordHearer(CANDIDATES), new Float32Array(RATE * 2))).toEqual([]);
  });

  // A synthetic strum is not a guitar, so the engine may decline it; what it must never do is name another chord.
  it.each(['G', 'C', 'Em', 'D'])('never names another chord for a strummed %s', (name) => {
    for (const heard of hear(new ChordHearer(CANDIDATES), strum(name))) expect(heard).toBe(name);
  });

  it('reports each strum once, though the listener keeps sending its later windows', () => {
    const h = new ChordHearer(CANDIDATES);
    const audio = plucked(D, 3, {}, 1.6);
    const onsets: number[] = [];
    for (let i = 0; i < audio.length; i += BLOCK) for (const x of h.hear(audio.subarray(i, i + BLOCK), RATE)) onsets.push(x.at);
    expect(onsets.length).toBeGreaterThan(0);
    expect(new Set(onsets).size).toBe(onsets.length);
  });

  // A pause, the end of a take or a new mic rate used to drop a strum mid-verdict without a trace.
  /** A hearer fed the start of one plucked D, stopped while that strike still waits on verdicts. */
  function midStrum() {
    const h = new ChordHearer(CANDIDATES);
    const audio = plucked(D, 1, {}, 1.6);
    let i = 0;
    for (; i < audio.length && h.lastOnset === -Infinity; i += BLOCK) h.hear(audio.subarray(i, i + BLOCK), RATE);
    return { h, onset: h.lastOnset, rest: audio.subarray(i) };
  }

  it('returns a strike still open as unsettled on flush, and never reports it after', () => {
    const { h, onset, rest } = midStrum();
    expect(h.flush()).toEqual([expect.objectContaining({ at: onset, chord: null, source: 'strike' })]);
    expect(h.flush()).toEqual([]);
    for (let i = 0; i < rest.length; i += BLOCK) expect(h.hear(rest.subarray(i, i + BLOCK), RATE).map((x) => x.at)).not.toContain(onset);
  });

  // The listener can move on to a new onset without ever sending an open strum's last window. No synth take makes it
  // drop one on demand, so the listener's real windows are replayed out of order: A's first, then a later onset, then A's last.
  it('records a strum the listener dropped for a newer onset as unsettled, and ignores its late windows', () => {
    const h = new ChordHearer(CANDIDATES);
    type Stream = { push(block: ArrayLike<number>): StrumEvidence[]; checkpointCount: number };
    const listener = () => (h as unknown as { listener: Stream }).listener;
    h.hear(new Float32Array(BLOCK), RATE);
    const real = listener();
    const windows: StrumEvidence[] = [];
    const audio = plucked(D, 1, {}, 1.6);
    for (let i = 0; i < audio.length; i += BLOCK) windows.push(...real.push(audio.subarray(i, i + BLOCK)));
    const a0 = windows.find((w) => !w.sustain && w.checkpoint === 0);
    const aLast = windows.findLast((w) => w.onsetTime === a0?.onsetTime);
    if (!a0 || !aLast || aLast === a0) throw new Error('expected one strike with several windows');
    // Swaps the private listener: rename `listener` in chordHearer.ts and this cast needs the new name.
    const queue = [[a0], [{ ...a0, onsetTime: a0.onsetTime + 2 }], [aLast]];
    (h as unknown as { listener: Stream }).listener = { push: () => queue.shift() ?? [], checkpointCount: real.checkpointCount };
    expect(h.hear(new Float32Array(BLOCK), RATE)).toEqual([]);
    h.hear(new Float32Array(BLOCK), RATE);
    expect(h.unsettled).toEqual([expect.objectContaining({ at: a0.onsetTime, chord: null, source: 'strike' })]);
    expect(h.hear(new Float32Array(BLOCK), RATE)).toEqual([]);
  });

  it('reports a strike still open as unsettled when the mic rate changes', () => {
    const { h, onset } = midStrum();
    h.hear(new Float32Array(BLOCK), 48000);
    expect(h.unsettled).toEqual([expect.objectContaining({ at: onset, chord: null, source: 'strike' })]);
  });

  // The drill compares onsets against lastOnset; the old clock's value would hide new strums until passed.
  it('restarts lastOnset with the clock on a new mic rate, and keeps counting strikes across it', () => {
    const { h } = midStrum();
    expect(h.strikes).toBe(1);
    h.hear(new Float32Array(BLOCK), 48000);
    expect(h.lastOnset).toBe(-Infinity);
    expect(h.clock).toBe(1);
    expect(h.strikes).toBe(1);
  });

  // A D whose only F# (high e) rings flat sits nearer Dm on chroma. With Dm in the pool the engine's third
  // tie-break can still hear that F# is closer to F# than to F.
  it('credits a D with its high e 35 cents flat, in a G/D changes drill', () => {
    expect(credited(['G', 'D'], D, { 5: -35 }).filter((c) => c === 'D').length).toBeGreaterThanOrEqual(5);
  });

  it.todo('credits a D with its high e 45 cents flat in 5 of 6 takes (3 of 6 on this fixture: the D decider calls the rest wrong-chord)');

  it.each([0, 20, 40])('never credits a Dm with its high e %i cents sharp as D', (c) => {
    expect(credited(['D'], DM, { 5: c })).not.toContain('D');
  });

  it('never credits a D with a flat high e as Dm, in a D/Dm drill', () => {
    for (const c of [-35, -45]) expect(credited(['D', 'Dm'], D, { 5: c })).not.toContain('Dm');
  });

  // The engine's grade rides on every accepted chord. It misses many damped strings, so no test claims it finds them.
  it('grades a full D clean, and never grades a chord it did not accept', () => {
    expect(SEEDS.map((x) => first(['G', 'D'], D, {}, x)?.grade)).toEqual(SEEDS.map(() => 'clean'));
    const damped = MANY.map((x) => first(['G', 'C'], [3, 2, 0, -1, -1, 3], {}, x));
    expect(damped.some((h) => h?.grade === 'partial')).toBe(true);
    for (const h of damped) expect(h?.grade !== undefined).toBe(h?.chord != null);
  });

  it('never credits a D5 (no third) as D', () => {
    expect(credited(['D'], [-1, -1, 0, 2, 3, -1])).not.toContain('D');
  });

  it.todo('never credits an Am with its B-string C 35-45 cents sharp as A (engine gap, chords-5)');
  it.todo('never credits an Em with a sharp G string as E (engine gap, chords-5)');

  // The open A's own pitch is measured, so the first strum counts.
  it.each([['Dm', 1], ['D', 2]])('counts a %s with the open A ringing as partial, and names the string', (name, top) => {
    for (const s of [11, 13]) expect(first([name, 'C'], [-1, 0, 0, 2, 3, top], {}, s)).toMatchObject({ chord: name, grade: 'partial', ringing: { chord: name, suspects: [{ string: 1, kind: 'extra' }] } });
  });

  it.each([['Bbmaj7', 'Dm', [-1, 1, 0, 2, 3, 1]], ['Fmaj7', 'Am', [1, 0, 2, 2, 1, 0]]])('does not take the fretted low string of a %s for one ringing open under %s', (_, name, grip) => {
    for (const s of SEEDS) expect(first([name], grip, {}, s)?.ringing).toBeUndefined();
  });

  it('reports a wrong fret as close, but not tone only', () => {
    const h = first(['C'], [-1, 4, 2, 0, 1, 0], {}, 11);
    expect(h?.chord).toBeNull();
    expect(h?.near).toMatchObject({ chord: 'C', toneOnly: false });
  });

  // Two strings out of place are never tone only. No open grip rings two extra chord tones, so the guard is checked directly too.
  it('reports a D with the open A and low E ringing as close, not tone only', () => {
    const h = first(['D'], [0, 0, 0, 2, 3, 2], {}, 11);
    expect(h?.near?.suspects).toHaveLength(2);
    expect(h?.near?.toneOnly).toBe(false);
  });

  // Once a strike rings long enough to place the low E's pitch, the D counts. These takes strum slowly, so few of their strikes do.
  it('counts a D strummed from the low E as partial, never as Dm, and names the lowest string first', () => {
    const heard = SEEDS.flatMap((s) => {
      const h = new ChordHearer(['D', 'Dm']), audio = plucked([0, 0, 0, 2, 3, 2], 1, {}, 1.6, s);
      return Array.from({ length: Math.ceil(audio.length / BLOCK) }, (_, i) => h.hear(audio.subarray(i * BLOCK, (i + 1) * BLOCK), RATE)).flat().filter((x) => x.source === 'strike' && x.chord);
    });
    expect(heard.length).toBeGreaterThanOrEqual(SEEDS.length);
    for (const x of heard) expect([x.chord, x.grade, x.ringing?.suspects.map((q) => q.string)]).toEqual(['D', 'partial', [0, 1]]);
  });

  // The rivals are built at the capo too: a capo-2 D shape (sounding E) with a flat high e still beats its Dm rival.
  it('credits a capo-2 D shape with its high e 35 cents flat in most takes, against the capo-2 rivals', () => {
    const heard = MANY.map((s) => first(['G', 'D'], [-1, -1, 2, 4, 5, 4], { 5: -35 }, s, 2)?.chord);
    expect(heard.filter((c) => c === 'D').length).toBeGreaterThanOrEqual(12);
    expect(heard).not.toContain('Dm');
  });
});
