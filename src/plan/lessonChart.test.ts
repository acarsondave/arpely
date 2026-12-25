import { describe, expect, it } from 'vitest';
import { perform } from '../riffs/perform';
import { songTab } from '../riffs/chartTab';
import { strumFor } from '../songs/strum';
import { timeline } from '../songs/timeline';
import type { LessonSong } from '../store/lessonSong';
import { chartOf, readableLesson } from './lessonChart';
import { ReadingError, songFrom } from './reading';
import { readable, toSong } from './savedSongs';

/* Six real lessons as the reading tool handed them over, chosen before the tool had seen them. */
const readings = Object.entries(import.meta.glob<Record<string, unknown>>('./fixtures/lessons/*.json', { eager: true, import: 'default' }));
const lessons = readings.map(([path, r]) => [path.replace(/.*\/|\.json/g, ''), r] as const);

const beatsIn = (u: LessonSong) => new Map(u.sections.map((p) => [p.label, p.chords.reduce((n, c) => n + c.beats, 0)]));

it('has all six lessons', () => expect(lessons).toHaveLength(6));

describe.each(lessons)('%s', (_, reading) => {
  const song = songFrom(reading, 5);

  it('keeps everything the reading holds, and loads again unchanged', () => {
    expect(song.sections).toEqual(reading.parts);
    expect(song.doubts).toEqual(reading.doubts);
    expect([song.strums, song.order, song.notes, song.lesson, song.bpm]).toEqual([reading.strums, reading.order, reading.notes, reading.video, reading.bpm]);
    const again: unknown = JSON.parse(JSON.stringify(song));
    expect(readable(again)).toBe(true);
    expect(again).toEqual(song);
  });

  it('shows every part it plays, at its full length', () => {
    const chart = toSong(song);
    const lengths = beatsIn(song);
    expect(chart.sections).toHaveLength(song.order.length || song.sections.length);
    for (const s of chart.sections) expect(s.bars).toHaveLength(Math.ceil((lengths.get(s.label) ?? 0) / song.beatsPerBar));
  });

  it('plays from the first bar to the last', () => {
    const chart = toSong(song);
    const t = timeline(chart);
    const tab = songTab(chart, t);
    const { hits } = perform({ ...tab, slots: t.bars.length * tab.bar });
    const struck = new Set(hits.map((h) => Math.floor(h.t / tab.bar)));
    expect(struck.size).toBe(t.bars.length);
  });
});

/** Three beats to a bar, with everything a lesson can hold that a chart from the editor can't. */
const odd = {
  reading: 1, id: 'my-odd', title: 'Odd', artist: '', capo: 0, bpm: null, beatsPerBar: 3, tuning: 'D A D G B E',
  video: { id: 'abc', title: 'Odd lesson', by: 'Someone', seconds: 60 },
  strums: [{ id: 'A', name: 'Main', slots: 'D-D-D-DUDUDU', bars: 2 }, { id: 'B', name: 'Not known', slots: '', bars: 1 }],
  parts: [
    { id: 'p1', label: 'Verse', at: 4, strum: 'A', chords: [{ id: 'c1', name: 'G', beats: 1.5 }, { id: 'c2', name: 'Gmaj9/B', beats: 4.5 }, { id: 'c3', name: null, beats: 1 }] },
    { id: 'p2', label: 'Chorus', strum: 'B', chords: [{ id: 'c4', name: 'D', beats: 3 }] },
  ],
  order: ['p2', 'p1', 'p2'],
  doubts: [{ id: 'd1', about: 'speed', why: 'not-heard', said: 'No steady playing was heard' }],
  notes: [],
};
const oddSong = songFrom(odd, 1);

// An older version keeps a song that has `sections`, and opens one that also has bars and a strum (lessonSong.ts).
it('is never taken for a chart from the editor', () => {
  expect(oddSong).not.toHaveProperty('strum');
  expect(oddSong.sections.some((p) => 'bars' in p)).toBe(false);
});

describe('a chart cut from a row of chords', () => {
  const chart = chartOf(oddSong);
  const verse = chart.sections[1]?.bars;

  it('follows the order the parts are played in', () => expect(chart.sections.map((s) => s.label)).toEqual(['Chorus', 'Verse', 'Chorus']));

  it('changes chord between beats and carries one over the bar line', () => {
    expect(verse?.map((b) => [b.chord, b.then])).toEqual([['G', [{ chord: 'Gmaj9/B', at: 1.5 }]], ['Gmaj9/B', undefined], ['N.C.', undefined]]);
  });

  it('takes each bar’s half of a two-bar strum, and rests in silence', () => expect(verse?.map((b) => b.strum)).toEqual(['D-D-D-', 'DUDUDU', '------']));

  it('invents no strum where none is known', () => expect(strumFor(chart, chart.sections[0]?.bars[0]?.strum).strokes).toEqual([]));

  it('lists silence as no chord', () => expect(chart.chords).toEqual(['G', 'Gmaj9/B', 'D']));

  it('makes no extra bar out of thirds of a beat', () => {
    const third = { name: 'G', beats: 1 / 3 };
    const thirds = { ...oddSong, order: [], sections: [{ id: 'p', label: 'P', strum: null, chords: Array.from({ length: 36 }, (_, i) => ({ ...third, id: `t${i}` })) }] };
    expect(chartOf(thirds).sections[0]?.bars).toHaveLength(4);
  });

  it.each([9, 12])('counts %i/8 in eighths', (beatsPerBar) => {
    expect(strumFor({ ...chart, beatsPerBar }, 'D'.repeat(beatsPerBar)).counts).toEqual(Array.from({ length: beatsPerBar }, (_, i) => String(i + 1)));
  });

  it('counts twelve strokes in 6/8 as sixteenths', () => {
    expect(strumFor({ ...chart, beatsPerBar: 6 }, 'D-DUDUD-DUDU').counts).toEqual(['1', '&', '2', '&', '3', '&', '4', '&', '5', '&', '6', '&']);
  });
});

describe('a record that can’t be shown whole', () => {
  const [part] = oddSong.sections;
  it.each([
    ['a later format', { format: 3 }],
    ['a length that isn’t one', { sections: [{ ...part, chords: [{ id: 'c1', name: 'G', beats: 0 }] }] }],
    ['a length past any song', { sections: [{ ...part, chords: [{ id: 'c1', name: 'G', beats: 1e9 }] }] }],
    ['an order past any song', { order: Array.from({ length: 5000 }, () => 'p2') }],
    ['a speed nobody plays', { bpm: 1e6 }],
    ['a stroke nobody knows', { strums: [{ id: 'A', name: 'Main', slots: 'D?', bars: 1 }] }],
  ])('is kept unread: %s', (_, change) => expect(readable({ ...oddSong, ...change })).toBe(false));

  it('may hold fields from a later version', () => expect(readableLesson({ ...oddSong, riffs: [{ id: 'r1' }] })).toBe(true));
});

describe('a reading that can’t become a song', () => {
  it.each([
    ['nothing', null],
    ['a later version', { ...odd, reading: 2 }],
    ['an id that isn’t a song of the learner’s own', { ...odd, id: 'stand-by-me' }],
    ['no chords', { ...odd, parts: [], order: [], doubts: [] }],
    ['an order naming a part that isn’t there', { ...odd, order: ['p9'] }],
    ['two chords with one id', { ...odd, parts: [...odd.parts, { id: 'p3', label: 'End', strum: null, chords: [{ id: 'c1', name: 'G', beats: 4 }] }] }],
    ['a doubt about a chord that isn’t there', { ...odd, doubts: [{ id: 'd', about: 'chord', why: 'heard', said: 'x', chords: ['c99'] }] }],
  ])('is refused: %s', (_, reading) => expect(() => songFrom(reading, 1)).toThrow(ReadingError));
});
