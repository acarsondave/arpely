import { describe, expect, it } from 'vitest';
import { gridOf, writtenSlots } from './draft';
import { toAscii, type Mark, type Note } from './model';
import { parseTab } from './parse';

/** Six lines with everything on the D string. */
const onD = (body: string) => ['e', 'B', 'G', 'D', 'A', 'E'].map((s) => `${s}|${s === 'D' ? body : body.replace(/[^|]/g, '-')}`).join('\n');
const read = (body: string) => {
  const r = parseTab(onD(body));
  if (!r.ok) throw new Error(r.error.message);
  return r.riff;
};
const times = (body: string) => read(body).notes.map((n) => n.t);
const upTo = (n: number) => Array.from({ length: n }, (_, t) => t);

describe('keeping a pasted tab in time with the song', () => {
  const EIGHTHS = '-5-7-5-7-5-7-5-7-|';

  it('gives the spare hyphen after a bar line no time', () => {
    expect(times('-0-1-2-3-|-0-1-2-3-|')).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('leads a short first bar into the next downbeat', () => {
    expect(times('-3-|-0-1-2-3-|-0-1-2-3-|')).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it('reads a bar typed wider than the rest as faster notes, not as a longer bar', () => {
    const riff = read('-0-2-|-0-2-|-0-1-2-3-|');
    expect(riff.bar).toBe(4);
    expect(riff.notes.map((n) => n.t)).toEqual([0, 2, 4, 6, 8, 9, 10, 11]);
  });

  it.each([
    ['two frets of two digits', '-5-7-5-7-5-7-10-12-|'],
    ['nothing but two-digit frets', '-10-12-10-12-10-12-10-12-|'],
    ['seven two-digit frets', '-10-12-10-12-10-12-10-9-|'],
    ['two spare hyphens at the end', '-5-7-5-7-5-7-5-7--|'],
  ])('keeps a bar of eighths even with %s', (_, odd) => {
    const riff = read(EIGHTHS + EIGHTHS + odd);
    expect(riff.bar).toBe(8);
    expect(riff.notes.map((n) => n.t)).toEqual(upTo(24));
  });

  it('counts the last note of a bar typed with no spare hyphens', () => {
    const riff = read('0-1-2-3-4-5-6-7|');
    expect([riff.bar, riff.slots]).toEqual([8, 8]);
    expect(riff.notes.map((n) => n.t)).toEqual(upTo(8));
  });

  it('keeps a 3+3+2 rhythm', () => {
    const riff = read('0-----3-----5---|0-----3-----5---|');
    expect([riff.bar, riff.notes.map((n) => n.t)]).toEqual([8, [0, 3, 6, 8, 11, 14]]);
  });

  it('never puts two columns on one slot, however unevenly a bar is typed', () => {
    const riff = read(`${EIGHTHS}-5--7-5---7-5-7--5-7-|${EIGHTHS}`);
    expect(new Set(riff.notes.map((n) => n.t)).size).toBe(24);
  });
});

describe('technique marks', () => {
  it('keeps how a note is played, and doesn’t read a bend’s target as a note', () => {
    const riff = read('-5h7-7b9-x---|');
    expect(riff.notes.map((n) => [n.f, n.t])).toEqual([[5, 0], [7, 1], [7, 2]]);
    expect(riff.marks).toEqual([{ s: 3, t: 0, k: 'h' }, { s: 3, t: 2, k: 'b', to: 9 }, { s: 3, t: 4, k: 'x' }]);
  });

  it('come back the same from the text the editor shows', () => {
    const notes = [{ s: 2, f: 12, t: 0 }, { s: 2, f: 14, t: 1 }, { s: 1, f: 15, t: 2 }, { s: 3, f: 5, t: 4 }, { s: 3, f: 7, t: 5 }];
    const marks: Mark[] = [{ s: 2, t: 0, k: 'h' }, { s: 1, t: 2, k: 'b', to: 17 }, { s: 5, t: 3, k: 'x' }, { s: 3, t: 4, k: '/' }, { s: 3, t: 5, k: '~' }];
    const r = parseTab(toAscii({ name: '', bpm: 80, bar: 8, slots: 8, notes, marks }).join('\n'));
    expect(r.ok && r.riff.notes).toEqual(notes);
    expect(r.ok && r.riff.marks).toEqual([...marks].sort((a, b) => a.t - b.t));
  });
});

describe('switching between Paste and Tap', () => {
  /** Repeatable pseudo-random numbers, so a failure names a seed that fails again. */
  const random = (seed: number) => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const KINDS = ['h', 'p', '/', '\\', 'b', '~'] as const;

  /** A tab of up to four bars with rests, chords, muted strings and marks. */
  function madeUp(seed: number, bar: number) {
    const r = random(seed);
    const [slots, density, top] = [bar * (1 + Math.floor(r() * 4)), 0.1 + r() * 0.8, r() < 0.5 ? 25 : 10];
    const notes: Note[] = [];
    const marks: Mark[] = [];
    for (let t = 0; t < slots; t++) {
      if (r() > density) continue;
      for (const s of [0, 1, 2, 3, 4, 5].filter(() => r() < 0.25)) {
        if (r() < 0.1) {
          marks.push({ s, t, k: 'x' });
          continue;
        }
        const f = Math.floor(r() * top);
        notes.push({ s, f, t });
        const k = r() < 0.2 ? KINDS[Math.floor(r() * KINDS.length)] : undefined;
        if (k) marks.push({ s, t, k, ...(k === 'b' && r() < 0.7 ? { to: f + 2 } : {}) });
      }
    }
    return { notes, marks };
  }

  it.each([[8, 10], [8, 25], [6, 10], [6, 25]])('reads back bars of %i where every note is joined to the next (frets under %i)', (bar, top) => {
    for (let seed = 1; seed <= 100; seed++) {
      const r = random(seed);
      const notes = Array.from({ length: bar * (1 + (seed % 4)) }, (_, t) => ({ s: 3, f: Math.floor(r() * top), t }));
      const marks = notes.map(({ s, t }) => ({ s, t, k: KINDS[Math.floor(r() * 4)] ?? 'h' }));
      const back = parseTab(toAscii({ name: '', bpm: 80, bar, slots: notes.length, notes, marks }).join('\n'), '', bar);
      if (!back.ok) throw new Error(`seed ${seed}: ${back.error.message}`);
      expect({ seed, ...back.riff }).toMatchObject({ seed, bar, slots: notes.length, notes, marks });
    }
  });

  it.each([[8, '4/4'], [6, '3/4 and 6/8'], [4, 'quarters in 4/4'], [3, 'quarters in 3/4'], [16, 'sixteenths']])('never changes the music with %i slots a bar (%s)', (bar) => {
    for (let seed = 1; seed <= 300; seed++) {
      const { notes, marks } = madeUp(seed, bar);
      if (!notes.length) continue;
      let g = gridOf(notes, bar, marks);
      for (const pass of [1, 2]) {
        const r = parseTab(toAscii({ name: '', bpm: 80, bar: g.bar, slots: writtenSlots(g), notes: g.notes, marks: g.marks }).join('\n'), '', g.bar);
        if (!r.ok) throw new Error(`seed ${seed}, pass ${pass}: ${r.error.message}`);
        g = gridOf(r.riff.notes, r.riff.bar, r.riff.marks);
        expect({ seed, bar: g.bar, notes: g.notes, marks: g.marks }).toEqual({ seed, bar, notes, marks });
      }
    }
  });
});
