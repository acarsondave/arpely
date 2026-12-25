import type { Song } from '../plan/songs';
import { chordsOf, partAt } from '../plan/barChords';
import { strumFor } from '../songs/strum';
import type { Timeline } from '../songs/timeline';
import { shapeOf } from '../ui/Chord';
import type { Mark, Note } from './model';

/** A strum of the shape already written in the bar, drawn quieter than the first so a change of chord stands out. */
export type Stroke = { t: number; shape: readonly { s: number; f: number }[] };
export type Hand = 'D' | 'U' | 'X';

// Shapes run low E to high e; tab strings run the other way.
const notesOf = (chord: string) => [...(shapeOf(chord) ?? '')].flatMap((c, i) => (c === 'x' ? [] : [{ s: 5 - i, f: Number(c) }])).reverse();

/** One bar of chords. Each shape is written once, where it's first strummed, and later strums repeat it quietly. */
export function chordBar(song: Song, b: Timeline['bars'][number], bar: number, out: { notes: Note[]; marks: Mark[]; strokes: Stroke[]; hands: Map<number, Hand>; stops: number[] }) {
  // Never past the bar's last slot, where it would sound with the next bar's chord.
  const slotOf = (beat: number) => Math.min(bar - 1, Math.round((beat * bar) / song.beatsPerBar));
  const chords = chordsOf(b).map((c) => ({ shape: notesOf(c.chord), at: slotOf(c.at), written: false, slapped: false }));
  const t0 = b.index * bar;
  // Silence, or a chord nobody has drawn: nothing is struck, and the chord before it doesn't ring on through it.
  out.stops.push(...chords.filter((c) => !c.shape.length).map((c) => t0 + c.at));
  const write = (c: (typeof chords)[number], t: number) => {
    c.written = true;
    out.notes.push(...c.shape.map((n) => ({ ...n, t })));
  };
  const { strokes, counts } = strumFor(song, b.strum);
  // Arrows with no count, or a count this tab's slots can't hold: each chord rings from its beat rather than an invented rhythm.
  if (!counts || bar % strokes.length) {
    for (const c of chords) write(c, t0 + c.at);
    // The same chord again is no change to show, but it is struck again.
    (b.then ?? []).forEach((c, i, all) => {
      if (c.chord === (all[i - 1]?.chord ?? b.chord)) out.strokes.push({ t: t0 + slotOf(c.at), shape: notesOf(c.chord) });
    });
    return;
  }
  strokes.forEach((k, i) => {
    if (k === '-') return;
    const t = t0 + (i * bar) / strokes.length;
    const c = chords[partAt(b, (i * song.beatsPerBar) / strokes.length + 1e-6)];
    if (!c) return;
    out.hands.set(t, k);
    if (k === 'X') {
      c.slapped = true;
      out.marks.push(...c.shape.map(({ s }) => ({ s, t, k: 'x' as const })));
    } else if (c.written) out.strokes.push({ t, shape: c.shape });
    else write(c, t);
  });
  // A chord the strum rests through still has to be played: it's written on the beat it comes in on.
  for (const c of chords.slice(1)) if (!c.written && !c.slapped) write(c, t0 + c.at);
}
