import { describe, expect, it } from 'vitest';
import { MODULES } from '../plan/curriculum';
import { SONGS, songById, songByTitle, type Song } from '../plan/songs';
import { chartAt, follows, videoAt } from './anchors';
import { gridStrum, strumFor } from './strum';
import { hitIn, searchSongs, songPath, songsView, timingPath } from './search';
import { blankTiming, cursorOf, nudge, retake, tap, timedSong, youtubeIdOf } from './timings';
import { advance, barAt, chartLines, lineOf, nextSection, prevSection, seekTo, sectionAt, timeline } from './timeline';

const song = (over: Partial<Song>): Song => ({
  id: 't',
  title: 'T',
  artist: 'A',
  bpm: 120,
  beatsPerBar: 4,
  strum: 'D',
  chords: ['G', 'C'],
  sections: [
    { label: 'Verse', bars: [{ chord: 'G' }, { chord: 'G' }, { chord: 'C' }, { chord: 'C' }] },
    { label: 'Chorus', bars: [{ chord: 'C' }, { chord: 'G' }] },
  ],
  ...over,
});

function need(id: string) {
  const s = songById(id);
  if (!s) throw new Error(`no song ${id}`);
  return s;
}

describe('catalogue', () => {
  it('charts only chords the detector knows', () => {
    const known = new Set(['A', 'C', 'D', 'E', 'G', 'Am', 'Dm', 'Em', 'F']);
    for (const s of SONGS) {
      for (const c of s.chords) expect(known.has(c), `${s.id} lists ${c}`).toBe(true);
      for (const sec of s.sections) for (const b of sec.bars) expect(known.has(b.chord), `${s.id} plays ${b.chord}`).toBe(true);
    }
  });

  it('carries no lyrics: every field is chart data, and every bar is a chord, strum or tag', () => {
    for (const s of SONGS) {
      for (const sec of s.sections) {
        for (const b of sec.bars) expect(Object.keys(b).every((k) => k === 'chord' || k === 'strum' || k === 'tag')).toBe(true);
        expect(sec.label).toMatch(/^[A-Z][a-z-]*( \d)?( \(fast\))?$/);
      }
    }
  });

  it('has ten songs with unique ids, and the curriculum song resolves', () => {
    expect(new Set(SONGS.map((s) => s.id)).size).toBe(10);
    for (const m of MODULES) if (m.song) expect(songByTitle(m.song.title)?.id).toBe('bad-moon-rising');
  });
});

describe('chart clock', () => {
  it('a bar lasts beatsPerBar beats at the chart tempo, 6/8 counted in clicks', () => {
    expect(timeline(song({})).barSeconds).toBe(2);
    const fade = timeline(need('fade-into-you'));
    expect(fade.barSeconds).toBeCloseTo((60 / 157) * 6);
    // 127 bars, as the record measures.
    expect(fade.bars.length).toBe(127);
  });

  it('pace slows the clock, not the song: 2 real seconds at 75% move 1.5 song seconds', () => {
    const t = timeline(song({}));
    expect(advance(t, 0, 2, 0.75, false).pos).toBeCloseTo(1.5);
    expect(barAt(t, 1.5)).toBe(0);
    expect(barAt(t, advance(t, 0, 4, 0.75, false).pos)).toBe(1);
  });

  it('stops at the end without loop', () => {
    const t = timeline(song({}));
    expect(advance(t, 11.5, 1, 1, false)).toEqual({ pos: 12, ended: true });
  });

  it('loop wraps to the section start and keeps the overshoot', () => {
    const t = timeline(song({}));
    // Verse is bars 0-3, 0-8 s. 7.5 + 1 = 8.5, half a second into the loop's first bar.
    expect(advance(t, 7.5, 1, 1, true).pos).toBeCloseTo(0.5);
    // In the last section the loop wraps there too instead of ending.
    expect(advance(t, 11.5, 1, 1, true)).toEqual({ pos: 8.5, ended: false });
  });

  it('section skips: back restarts a section once past its first bar, else goes to the one before', () => {
    const t = timeline(song({}));
    expect(sectionAt(t, 9)).toBe(1);
    expect(prevSection(t, 11)).toBe(8);
    expect(prevSection(t, 8.5)).toBe(0);
    expect(nextSection(t, 1)).toBe(8);
    expect(nextSection(t, 9)).toBe(12);
  });

  it('a seek lands on the downbeat of the bar it falls in', () => {
    const t = timeline(song({}));
    expect(seekTo(t, 5.3)).toBe(4);
    expect(seekTo(t, 99)).toBe(10);
  });
});

describe('strum grid', () => {
  it('takes gridded sheets as written and places shorthand only where it is not a guess', () => {
    expect(gridStrum('DDUUDU', 4, 2).strokes.join('')).toBe('D-DU-UDU');
    expect(gridStrum('DD', 4, 2).strokes.join('')).toBe('D---D---');
    expect(gridStrum('DDDDDD', 4, 2).counts).toBeNull();
    expect(gridStrum('D-XU-UX-', 4, 2).counts?.join(' ')).toBe('1 & 2 & 3 & 4 &');
  });

  it('counts 6/8 one slot per click and Get Lucky on sixteenths', () => {
    expect(strumFor(need('fade-into-you')).counts?.join('')).toBe('123456');
    expect(strumFor(need('get-lucky')).strokes).toHaveLength(16);
  });
});

describe('library search and deep link', () => {
  it('finds a title through curly apostrophes and by artist, case-blind', () => {
    expect(searchSongs(SONGS, "knockin' on").map((s) => s.id)).toEqual(['knockin-on-heavens-door']);
    expect(searchSongs(SONGS, 'MAZZY').map((s) => s.id)).toEqual(['fade-into-you']);
    expect(searchSongs(SONGS, '  ')).toBe(SONGS);
    expect(searchSongs(SONGS, 'zzz')).toEqual([]);
  });

  it('marks the hit in a title, and nothing when the match was the artist', () => {
    expect(hitIn('Knockin’ on Heaven’s Door', "heaven's")).toEqual([12, 20]);
    expect(hitIn('Fade Into You', 'mazzy')).toBeNull();
  });

  it('opens a chart only for an id the catalogue has, and says when it does not', () => {
    expect(songsView('')).toEqual({ kind: 'library' });
    expect(songsView('?song=')).toEqual({ kind: 'library' });
    expect(songsView('?song=stand-by-me')).toMatchObject({ kind: 'song', song: { id: 'stand-by-me' } });
    expect(songsView('?song=nope')).toEqual({ kind: 'missing', id: 'nope' });
    expect(songsView(new URL(songPath('stand-by-me'), 'https://x.test').search)).toMatchObject({ kind: 'song' });
  });
});

describe('chart lines', () => {
  it('breaks each section on its own lines and finds the line under a bar', () => {
    const t = timeline(song({}));
    const lines = chartLines(t, 3);
    expect(lines.map((l) => [l.section, l.first, l.bars.map((b) => b.index)])).toEqual([
      [0, true, [0, 1, 2]],
      [0, false, [3]],
      [1, true, [4, 5]],
    ]);
    expect(lineOf(lines, 3)).toBe(1);
    expect(lineOf(lines, 5)).toBe(2);
  });
});

describe('anchors', () => {
  const tapped = song({
    youtubeId: 'v',
    endSeconds: 34,
    sections: [
      { label: 'Verse', atSeconds: 10, bars: [{ chord: 'G' }, { chord: 'G' }, { chord: 'C' }, { chord: 'C' }] },
      { label: 'Chorus', atSeconds: 30, bars: [{ chord: 'C' }, { chord: 'G' }] },
    ],
  });

  it('follows only a linked recording with every section tapped', () => {
    expect(follows(tapped)).toBe(true);
    expect(follows({ ...tapped, youtubeId: undefined })).toBe(false);
    expect(follows({ ...tapped, sections: tapped.sections.map((x, i) => (i ? { ...x, atSeconds: undefined } : x)) })).toBe(false);
  });

  it('stretches each section between its taps, both ways', () => {
    if (!follows(tapped)) throw new Error('untapped');
    const t = timeline(tapped);
    // An 8 s verse tapped across 20 s of video, then a 4 s chorus across 4 s.
    expect(chartAt(t, tapped, 5)).toBe(0);
    expect(chartAt(t, tapped, 20)).toBeCloseTo(4);
    expect(chartAt(t, tapped, 32)).toBeCloseTo(10);
    expect(videoAt(t, tapped, 4)).toBeCloseTo(20);
    expect(videoAt(t, tapped, 10)).toBeCloseTo(32);
  });
});

describe('timing editor', () => {
  const two = song({ sections: [{ label: 'Verse', bars: [{ chord: 'G' }] }, { label: 'Chorus', bars: [{ chord: 'C' }] }] });

  it('taps sections in order and never out of it', () => {
    let t = blankTiming(two, 'abcdefghijk');
    expect(cursorOf(t)).toBe(0);
    t = tap(t, 0, 4.04) ?? t;
    expect(t.at[0]).toBe(4);
    expect(cursorOf(t)).toBe(1);
    // Seeked back behind the verse: the chorus can't land before it.
    expect(tap(t, 1, 3)).toBeNull();
    t = tap(t, 1, 20) ?? t;
    t = tap(t, 2, 30) ?? t;
    expect(cursorOf(t)).toBe(-1);
    expect(t.end).toBe(30);
    // A nudge stops short of its neighbour instead of crossing it.
    expect(nudge(t, 0, 16).at[0]).toBe(4);
    expect(nudge(t, 1, -0.1).at[1]).toBeCloseTo(19.9);
    expect(cursorOf(retake(t, 1))).toBe(1);
  });

  it('steers the chart only for the video it was tapped against', () => {
    const t = { ...blankTiming(two, 'abcdefghijk'), at: [1, 9], end: 20 };
    expect(follows(timedSong(two, t))).toBe(true);
    expect(follows(timedSong({ ...two, youtubeId: 'zzzzzzzzzzz' }, t))).toBe(false);
    expect(timingPath('x')).toBe(`${songPath('x')}&timing`);
    expect(songsView(`?song=${SONGS[0]?.id ?? ''}&timing`).kind).toBe('timing');
  });

  it('reads a video id out of the links people paste', () => {
    for (const link of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3', 'youtu.be/dQw4w9WgXcQ', 'https://music.youtube.com/watch?v=dQw4w9WgXcQ', 'https://youtube.com/shorts/dQw4w9WgXcQ', 'dQw4w9WgXcQ']) {
      expect(youtubeIdOf(link)).toBe('dQw4w9WgXcQ');
    }
    expect(youtubeIdOf('https://vimeo.com/123')).toBeNull();
    expect(youtubeIdOf('hello')).toBeNull();
  });
});
