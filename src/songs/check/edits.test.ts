import { describe, expect, it } from 'vitest';
import { chartOf, readableLesson } from '../../plan/lessonChart';
import { songFrom } from '../../plan/reading';
import type { LessonSong } from '../../store/lessonSong';
import { addAfter, addPart, changeChords, fillStrum, keepOrder, recount, removeChord, removePart, sayLength, setCount, setOrder, setSpeed, setStrum, settle, spanOf } from './edits';
import { stopsOf, type Stop } from './stops';

const readings = import.meta.glob<Record<string, unknown>>('../../plan/fixtures/lessons/*.json', { eager: true, import: 'default' });
const names = Object.keys(readings).map((path) => path.replace(/.*\/|\.json/g, ''));
const lesson = (name: string) => songFrom(readings[`../../plan/fixtures/lessons/${name}.json`], 1);
const lengths = (l: LessonSong, part: number) => l.sections[part]?.chords.map((c) => c.beats);

/** The answer a learner gives when the reading was right. */
function right(l: LessonSong, s: Stop): LessonSong {
  if (s.kind === 'chord' || s.kind === 'capo' || s.kind === 'speed') return s.keep ? s.keep.edit(l) : setSpeed(l, 90);
  if (s.kind === 'strum') return fillStrum(l, s.doubt, { slots: s.doubt.options?.[0]?.slots ?? 'D-D-D-D-', bars: 1 });
  return s.kind === 'order' ? keepOrder(l) : settle(l, s.id);
}

describe('the six lessons', () => {
  it('are all here', () => expect(names).toHaveLength(6));

  it.each(names)('%s goes from its marks to a clean chart, one question fewer each time', (name) => {
    let l = lesson(name);
    for (let left = stopsOf(l).length; left > 0; left--) {
      const [stop] = stopsOf(l);
      if (stop) l = right(l, stop);
      expect(stopsOf(l)).toHaveLength(left - 1);
      expect(readableLesson(l)).toBe(true);
    }
    expect(l.doubts).toEqual([]);
  });

  it.each(names)('%s stays a song after every other answer too', (name) => {
    const l = lesson(name);
    for (const s of stopsOf(l)) {
      for (const o of 'others' in s ? s.others : []) {
        const next = o.edit(l);
        expect(readableLesson(next)).toBe(true);
        expect(stopsOf(next).some((x) => x.id === s.id)).toBe(false);
      }
    }
  });
});

describe('questions', () => {
  it('asks speed first, the order last, and one doubt in two places once', () => {
    expect(stopsOf(lesson('best-part')).map((s) => s.kind)).toEqual(['speed', 'chord', 'hear']);
    const jolene = stopsOf(lesson('jolene'));
    expect(jolene.map((s) => s.kind)).toEqual(['chord', 'hear', 'order']);
    expect(jolene[0]).toMatchObject({ ask: 'Am for 2 bars?', where: 'Chorus, from bars 4 and 15' });
  });

  it('makes neither chord the safe one when the lesson and the sound disagree', () => {
    const stop = stopsOf(lesson('one')).find((s) => s.kind === 'chord' && s.doubt.about === 'chord');
    expect(stop).toMatchObject({ ask: 'G or Am?', even: true });
  });

  it('offers nothing twice, and nothing that would leave a song that can’t be opened', () => {
    const l = lesson('jolene');
    const ask = (about: string, options: object[]) => stopsOf({ ...l, doubts: [{ id: 'x', about, why: 'heard', said: 's', ...(about === 'chord' ? { chords: ['p2c1'], heard: 'Am' } : {}), options }] }).flatMap((s) => ('others' in s ? s.others.map((o) => o.label) : []));
    expect(ask('capo', [{ capo: 2.5 }, { capo: 1 }, { capo: 1 }])).toEqual(['Fret 1']);
    expect(ask('speed', [{ bpm: 5000 }, { bpm: 104.8 }, { bpm: 105.1 }])).toEqual(['105 bpm']);
    expect(ask('chord', [{ name: 'Am' }, { name: 'A7' }])).toEqual(['A7']);
  });

  it('asks about chords of different lengths one by one, so one answer can’t flatten them', () => {
    const l = { ...lesson('jolene'), doubts: [{ id: 'x', about: 'length', why: 'guess', said: '', chords: ['p2c1', 'p2c4', 'p2c7'] }] };
    const [four, eight] = stopsOf(l);
    if (four?.kind !== 'chord' || eight?.kind !== 'chord') throw new Error('two questions expected');
    expect([four.chords, eight.chords]).toEqual([['p2c1', 'p2c7'], ['p2c4']]);
    const next = four.keep?.edit(l) ?? l;
    expect(next.sections).toEqual(l.sections);
    expect(stopsOf(next)).toMatchObject([{ chords: ['p2c4'] }]);
  });

  it('shows a doubt it has no question for, in its own words', () => {
    const l = { ...lesson('jolene'), doubts: [{ id: 'x', about: 'fingering', why: 'new', said: 'The thumb may mute the low string' }] };
    expect(stopsOf(l)).toMatchObject([{ kind: 'other', doubt: { said: 'The thumb may mute the low string' } }]);
  });
});

describe('edits', () => {
  const l = lesson('jolene');
  const chorus = l.sections[1]?.chords.map((c) => c.id) ?? [];
  const [first = '', second = ''] = chorus;

  it('changes one chord and nothing else, and keeps fields it doesn’t know', () => {
    const next = changeChords({ ...l, riffs: ['later'] } as LessonSong, [first], { name: 'Em' });
    expect(next.sections[1]?.chords[0]?.name).toBe('Em');
    expect(next.sections[1]?.chords.slice(1)).toEqual(l.sections[1]?.chords.slice(1));
    expect(next).toHaveProperty('riffs', ['later']);
  });

  it('settles a doubt about a length by setting the length, not the name', () => {
    const marked = l.doubts.find((d) => d.about === 'length')?.chords ?? [];
    expect(changeChords(l, marked, { name: 'A7' }).doubts).toEqual(l.doubts);
    expect(changeChords(l, marked, { beats: 4 }).doubts.some((d) => d.about === 'length')).toBe(false);
    expect(changeChords(l, marked.slice(0, 1), { beats: 4 }).doubts[0]?.chords).toEqual(marked.slice(1));
  });

  it('adds a bar after a chord, and never empties a part or the song', () => {
    expect(lengths(addAfter(l, first), 1)?.slice(0, 3)).toEqual([4, 4, 4]);
    expect(addAfter(l, first).sections[1]?.chords).toHaveLength(chorus.length + 1);
    expect(removeChord(l, second).sections[1]?.chords.map((c) => c.id)).toEqual(chorus.filter((c) => c !== second));
    expect(removeChord(l, l.sections[0]?.chords[0]?.id ?? '')).toBe(l);
    const one = l.sections.reduce((song, p) => removePart(song, p.id), l);
    expect(one.sections).toHaveLength(1);
  });

  it('halves the lengths with the speed, so the chart lasts as long as before', () => {
    const seconds = (x: LessonSong) => ((lengths(x, 1) ?? []).reduce((a, b) => a + b, 0) * 60) / (x.bpm ?? 0);
    expect(recount(l, 0.5).bpm).toBe((l.bpm ?? 0) / 2);
    expect(seconds(recount(l, 0.5))).toBeCloseTo(seconds(l));
  });

  it.each([3, 4, 6])('counts in %i with strums that fit the bar', (beats) => {
    const next = setCount(l, beats);
    expect(lengths(next, 1)).toEqual(lengths(l, 1));
    expect(next.strums[0]?.slots).toHaveLength(beats === 6 ? 6 : beats * 2);
    expect(readableLesson(next)).toBe(true);
    expect(chartOf(next).sections.length).toBe(l.sections.length);
  });

  it('gives a strum to the parts named, and drops its own once nothing plays it', () => {
    const parts = l.sections.map((p) => p.id);
    const tried = setStrum(l, { slots: 'D-D-D-DU', bars: 1 }, parts);
    expect(tried.strums).toHaveLength(2);
    const again = setStrum(tried, { slots: 'D-D-D-D-', bars: 1 }, parts);
    expect(again.strums.map((s) => s.slots)).toEqual([l.strums[0]?.slots, 'D-D-D-D-']);
    expect(again.doubts.some((d) => d.about === 'strum')).toBe(false);
  });

  it('plays a new part last once there is an order, and with the rest while there is none', () => {
    const ordered = keepOrder(l);
    expect(addPart(ordered, 'Outro', 'new').order.at(-1)).toBe('new');
    expect(chartOf(addPart(l, 'Outro')).sections.at(-1)?.label).toBe('Outro');
  });

  it('cues the lesson a bar before the chord and loops to a bar after it', () => {
    const bar = 240 / (l.bpm ?? 0);
    const at = l.sections[1]?.at ?? 0;
    expect(spanOf(l, second)?.from).toBeCloseTo(at);
    expect(spanOf(l, second)?.to).toBeCloseTo(at + 3 * bar);
  });

  it('never cues a place the reading didn’t give, nor loops at a speed nobody knows', () => {
    const lost = { ...l, sections: l.sections.map((p) => ({ ...p, at: undefined })) };
    expect(spanOf(lost, second)).toBeNull();
    expect(spanOf({ ...l, bpm: null }, second)).toEqual({ from: l.sections[1]?.at });
  });

  it('scales the lengths still to choose from when the beat is recounted', () => {
    const d = { id: 'x', about: 'length', why: 'changed', said: '', chords: [first], options: [{ beats: 4 }, { beats: 12 }] };
    expect(recount({ ...l, doubts: [d] }, 0.5).doubts[0]?.options).toEqual([{ beats: 2 }, { beats: 6 }]);
  });

  it('fits the strums still to choose from to a new count', () => {
    const one = setCount(lesson('one'), 3);
    expect(one.doubts.flatMap((d) => d.options ?? []).flatMap((o) => o.slots ?? []).every((s) => s.length === 6)).toBe(true);
  });

  it('keeps a doubt about a strum no part plays until it is answered', () => {
    const doubt = { id: 'x', about: 'strum', why: 'by-ear', said: '', strum: 'Z' };
    const with2 = { ...l, strums: [...l.strums, { id: 'Z', name: 'Other', slots: '', bars: 1 }], doubts: [doubt] };
    expect(setStrum(with2, { slots: 'D-D-D-DU', bars: 1 }, l.sections.map((p) => p.id)).doubts).toEqual([doubt]);
    const filled = fillStrum(with2, doubt, { slots: 'D-D-D-DU', bars: 1 });
    expect(filled.sections).toEqual(l.sections);
    expect([filled.strums[1]?.slots, filled.doubts]).toEqual(['D-D-D-DU', []]);
  });

  it('settles a doubt about a strum with the only part that plays it', () => {
    const doubt = { id: 'x', about: 'strum', why: 'by-ear', said: '', strum: 'Z' };
    const [head, ...rest] = l.sections;
    if (!head) throw new Error('no parts');
    const solo = { ...l, strums: [...l.strums, { id: 'Z', name: 'Other', slots: 'D-D-D-D-', bars: 1 }], sections: [{ ...head, strum: 'Z' }, ...rest], doubts: [doubt] };
    expect(removePart(solo, head.id).doubts).toEqual([]);
  });

  it('settles the order when it is set by hand', () => expect(setOrder(l, ['p1', 'p2']).doubts.some((d) => d.about === 'order')).toBe(false));

  it('says a length the way a player counts it', () => {
    expect([1, 2.5, 4, 6, 8].map((n) => sayLength(n, 4))).toEqual(['1 beat', '2.5 beats', '1 bar', '6 beats', '2 bars']);
  });
});
