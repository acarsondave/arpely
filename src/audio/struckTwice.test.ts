import { expect, it } from 'vitest';
import type { Heard } from './chordHearer';
import { heardIn } from './heard.fixture';
import { plucked } from './pluckTone.fixture';
import { ProvenChords } from './struck';

const proven = (heard: Heard[]) => {
  const p = new ProvenChords();
  return heard.flatMap((h) => p.take(h) ?? []);
};
const messy = (at: number, chord: string, rang = 3) => ({ at, chord, source: 'strike', grade: 'partial', rise: 20, rang }) as Heard;

// A beginner's Dm and D were never clean on the phone recording, so setup never lit them.
it('proves a chord two messy strums name', () => {
  expect(proven([messy(1, 'D'), messy(3, 'D')])).toEqual(['D']);
  expect(proven([messy(1, 'D'), messy(3, 'G'), messy(5, 'D')])).toEqual(['D']);
  expect(proven([messy(1, 'D'), messy(3, 'G')])).toEqual([]);
});

it('needs two strums, not one heard twice or two that brushed two strings', () => {
  expect(proven([messy(1, 'D'), { ...messy(1.2, 'D'), source: 'sustain', rise: undefined }])).toEqual([]);
  expect(proven([messy(1, 'D', 2), messy(3, 'D', 2)])).toEqual([]);
});

// A knock or a plucked note over a ringing D rises about this much, and the D is what gets named.
it('needs a strong attack on both strums', () => {
  expect(proven([messy(1, 'D'), { ...messy(2, 'D'), rise: 3 }])).toEqual([]);
  expect(proven([{ ...messy(1, 'D'), rise: 3 }, messy(2, 'D')])).toEqual([]);
});

it('starts again for a chord the player took back', () => {
  const p = new ProvenChords();
  const take = (at: number) => p.take(messy(at, 'D'));
  expect([take(1), take(3)]).toEqual([null, 'D']);
  p.twice.forget('D');
  expect([take(5), take(7)]).toEqual([null, 'D']);
});

it('proves nothing from one open string plucked again and again', () => {
  for (const s of [0, 1, 2, 3, 4, 5]) {
    const open = [0, 1, 2, 3, 4, 5].map((i) => (i === s ? 0 : -1));
    expect(proven(heardIn(plucked(open, 4, {}, 1.2)))).toEqual([]);
  }
}, 30_000);

// Fmaj7 is Am plus one note, so each is easily taken for the other.
it('tells Am and Fmaj7 apart', () => {
  for (const seed of [11, 12, 13]) {
    expect(new Set(proven(heardIn(plucked([-1, 0, 2, 2, 1, 0], 4, {}, 1.5, seed))))).toEqual(new Set(['Am']));
    expect(new Set(proven(heardIn(plucked([-1, -1, 3, 2, 1, 0], 4, {}, 1.5, seed))))).toEqual(new Set(['Fmaj7']));
  }
}, 30_000);
