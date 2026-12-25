import { describe, expect, it } from 'vitest';
import { BOX_LICK, toAscii } from './model';
import { parseTab } from './parse';
import { RAMP, hear, miss, midiOf, startFollow, stepsOf } from './follow';
import { fixAt, gridOf, riffRecord, tap, undo } from './draft';
import { addOffset, addPass, emptyTally, summarise, weakestBar } from './session';
import { beatsPerMinute } from './count';
import { atShownTempo } from './mine';
import { playedWhen } from './Shelf';
import { songTiming, tabFor } from './songTab';

describe('parseTab', () => {
  it('reads its own tab back note for note', () => {
    const r = parseTab(toAscii(BOX_LICK).join('\n'), 'Box');
    expect(r.ok && r.riff.notes).toEqual(BOX_LICK.notes);
    expect(r.ok && [r.riff.bar, r.riff.slots]).toEqual([8, 16]);
  });

  it('reads low-E-first tab as the same riff', () => {
    const low = toAscii(BOX_LICK).reverse().join('\n');
    const r = parseTab(low);
    expect(r.ok && r.order).toBe('low-first');
    expect(r.ok && r.riff.notes).toEqual(BOX_LICK.notes);
  });

  it('reads two-digit frets, chord stacks and technique marks, skipping prose around the tab', () => {
    const text = ['Intro (let ring)', 'e|-----------|', 'B|-----------|', 'G|-----------|', 'D|-12h14-----|', 'A|-------0---|', 'E|-------0---|', ''].join('\n');
    const r = parseTab(text);
    expect(r.ok && r.riff.notes.map((n) => [n.s, n.f])).toEqual([[3, 12], [3, 14], [4, 0], [5, 0]]);
    expect(r.ok && new Set(r.riff.notes.slice(2).map((n) => n.t)).size).toBe(1);
  });

  it('refuses bass and 7-string tab with a clear error', () => {
    const bass = ['G|-----|', 'D|--2--|', 'A|-----|', 'E|-0---|'].join('\n');
    const seven = ['e|---|', 'B|---|', 'G|---|', 'D|-2-|', 'A|---|', 'E|---|', 'B|-0-|'].join('\n');
    const b = parseTab(bass);
    const s = parseTab(seven);
    expect(!b.ok && b.error.kind).toBe('bass');
    expect(!b.ok && b.error.message).toMatch(/bass/);
    expect(!s.ok && s.error.kind).toBe('seven');
  });

  const onE = (body: string) => ['e', 'B', 'G', 'D', 'A'].map((s) => `${s}|${body.replace(/[^|]/g, '-')}`).concat(`E|${body}`).join('\n');
  it.each([
    ['with lines only at its two ends', '-7-------7--10--7--5--3-------2-------|'],
    ['with bar lines at odd widths', '-7-------7--10--7--5--|-3-------2-------|'],
  ])('starts a tab %s on the 1 of a bar of four', (_, body) => {
    const r = parseTab(onE(body));
    expect(r.ok && [r.riff.bar, r.riff.notes[0]?.t]).toEqual([16, 0]);
  });

  it('knows one string of guitar tab with no closing line from bass tab', () => {
    const r = parseTab('E|0-0-2-0-3-0-5-4-');
    expect(!r.ok && r.error.message).toBe('Found 1 line of tab. Guitar tab has six, one per string.');
  });

  it('pins a pasted long dash to its line and character', () => {
    const lines = toAscii(BOX_LICK);
    lines[2] = `${lines[2]?.slice(0, 17)}–${lines[2]?.slice(18)}`;
    const r = parseTab(['', ...lines].join('\n'));
    expect(!r.ok && [r.error.kind, r.error.line, r.error.col]).toEqual(['char', 3, 17]);
    expect(!r.ok && r.error.message).toMatch(/long dash/);
    // The preview marks it on the staff: the G string, the slot after its 7.
    expect(!r.ok && r.error.at).toEqual({ s: 2, t: 8 });
  });
});

describe('note follower', () => {
  const riff = { notes: [{ s: 5, f: 5, t: 0 }, { s: 5, f: 8, t: 1 }, { s: 1, f: 1, t: 2 }, { s: 2, f: 0, t: 2 }] };
  // Low E 5th (A2), low E 8th (C3), then B 1st and open G together, which the mic can't check.
  const [a, c] = [45, 48];

  const cleanPass = (f = startFollow(riff)) => [a, c].reduce(hear, f);

  it('matches by pitch, so another position of the same note passes', () => {
    const f = hear(startFollow(riff), midiOf({ s: 4, f: 0 })); // open A = low E 5th fret
    expect(f.marks[0]).toBe('heard');
    expect(f.at).toBe(1);
  });

  it('waits on a wrong note and keeps what was played', () => {
    const f = hear(startFollow(riff), a + 1);
    expect([f.at, f.marks[0], f.was[0]]).toEqual([0, 'wrong', a + 1]);
    expect(hear(f, a).at).toBe(1);
  });

  it('leaves two pitches at once out of the score, and still ends the pass', () => {
    expect(stepsOf(riff).map((st) => st.t)).toEqual([0, 1]);
    const f = cleanPass();
    expect([f.passes, f.prev]).toEqual([1, { 0: 'heard', 1: 'heard' }]);
    // The same pitch on two strings is one thing to hear.
    expect(stepsOf({ notes: [{ s: 0, f: 0, t: 0 }, { s: 1, f: 5, t: 0 }] })).toHaveLength(1);
  });

  it('steps up 5% after two clean passes and never steps down', () => {
    let f = cleanPass();
    expect([f.speed, f.clean]).toEqual([RAMP.start, 1]);
    f = cleanPass(f);
    expect([f.speed, f.clean, f.sped]).toEqual([RAMP.start + RAMP.step, 0, true]);
    // A slip (a missed step) resets the clean count, not the speed.
    f = miss(hear(f, a));
    expect([f.speed, f.clean, f.passes]).toEqual([RAMP.start + RAMP.step, 0, 3]);
  });

  it('stops at full speed', () => {
    let f = startFollow(riff, 100);
    f = cleanPass(cleanPass(f));
    expect(f.speed).toBe(100);
  });

  it('drills only the looped stretch and keeps the finished pass for the result', () => {
    let f = startFollow(riff, RAMP.start, [1, 3]);
    expect(f.steps.map((st) => st.t)).toEqual([1]);
    f = hear(f, c);
    expect(f.passes).toBe(1);
    expect(f.prev).toEqual({ 1: 'heard' });
    expect(f.marks).toEqual({});
  });
});

describe('riff editor draft', () => {
  it('taps move the caret by the note length, Together stays on the slot, undo steps back', () => {
    let g = tap(gridOf([]), 5, 5);
    g = tap({ ...g, len: 2 }, 4, 7);
    expect(g.notes.map((n) => n.t)).toEqual([0, 1]);
    expect(g.caret).toBe(3);
    g = tap({ ...g, stack: true, len: 1 }, 3, 7);
    expect(g.notes.filter((n) => n.t === 1)).toHaveLength(2);
    expect(g.caret).toBe(3);
    expect(undo(g).notes).toHaveLength(2);
  });

  it('puts a new note in place of the old one unless Together is on, whichever string it is on', () => {
    const one = { ...tap(gridOf([]), 5, 5), caret: 0 };
    expect(tap(one, 4, 7).notes).toEqual([{ s: 4, f: 7, t: 0 }]);
  });

  it('fixes a pasted long dash so the tab parses', () => {
    const lines = toAscii(BOX_LICK);
    const bad = [...lines.slice(0, 2), (lines[2] ?? '').replace(/--/g, '-–'), ...lines.slice(3)].join('\n');
    const r = parseTab(bad, 'Box');
    expect(r.ok).toBe(false);
    const e = !r.ok ? r.error : null;
    const fixed = e && e.line !== null && e.col !== null ? fixAt(bad, e.line, e.col) : null;
    const again = parseTab(fixed ?? '', 'Box');
    expect(again.ok && again.riff.notes).toEqual(BOX_LICK.notes);
  });

  it('an edit keeps the reached speed; a new riff starts on the ramp', () => {
    const d = { name: ' Box ', bpm: 120, notes: BOX_LICK.notes, slots: 16, bar: 8 };
    expect(riffRecord(d, undefined, 1).speed).toBe(RAMP.start);
    const saved = { ...riffRecord(d, undefined, 1), speed: 80, clean: 3 };
    const next = riffRecord({ ...d, bpm: 100 }, saved, 2);
    expect([next.id, next.speed, next.clean, next.bpm, next.name]).toEqual([saved.id, 80, 3, 100, 'Box']);
  });
});

describe('atShownTempo', () => {
  const d = { name: 'Sun', bpm: 160, notes: BOX_LICK.notes, slots: 16, bar: 8 };
  const old = { ...riffRecord(d, undefined, 1), bpm: 80, beat: undefined, tempo: undefined };

  it('plays a riff from before tempos were kept at the bpm it was shown with, and leaves it there', () => {
    const now = atShownTempo(old);
    expect([now.bpm, beatsPerMinute(now)]).toEqual([160, 80]);
    expect(atShownTempo(now)).toEqual(now);
  });

  it('keeps the tempo that was set through an edit in an older version, which saves every pasted riff at 80', () => {
    const set = riffRecord({ ...d, bpm: 240 }, undefined, 1);
    expect(atShownTempo({ ...set, bpm: 80, updatedAt: 2 })).toMatchObject({ bpm: 240, tempo: 120 });
  });

  it('leaves a song\u2019s tab alone: it runs at the song\u2019s tempo', () => {
    const tab = { ...old, songId: 'stand-by-me' };
    expect(atShownTempo(tab)).toBe(tab);
    expect('tempo' in riffRecord({ ...d, songId: 'stand-by-me' }, undefined, 1)).toBe(false);
  });
});

describe('drill session result', () => {
  it('scores each note over the passes that reached it', () => {
    let t = addPass(emptyTally(), { 0: 'heard', 1: 'missed', 2: 'heard' });
    t = addPass(t, { 0: 'heard', 1: 'heard' });
    const s = summarise(t, 4);
    expect(s.heat).toEqual([1, 0.5, 1, undefined]);
    expect(s.cleanPct).toBe(80);
  });

  it('measures timing around the player, not against the mic lag', () => {
    // Every note 40 ms late is a steady player on a laggy mic: tight, not late.
    const t = [38, 40, 42, 40].reduce(addOffset, emptyTally());
    expect(summarise(t, 1).spread).toBe(1);
    expect(summarise(addOffset(emptyTally(), 5), 1).spread).toBeNull();
  });

  it('points the loop at the bar holding the weak notes', () => {
    expect(weakestBar([1, 1, 0.5, 0.4], [0, 4, 8, 12], 8)).toBe(1);
    expect(weakestBar([1, undefined], [0, 8], 8)).toBeNull();
  });

  it('says when a riff was played the way the library lists it', () => {
    const now = new Date(2026, 11, 14, 20).getTime();
    expect(playedWhen(new Date(2026, 11, 14, 9).getTime(), now)).toBe('Today');
    expect(playedWhen(new Date(2026, 11, 13, 23).getTime(), now)).toBe('Yesterday');
    expect(playedWhen(new Date(2026, 11, 1).getTime(), now)).toBe('1 Dec');
  });
});

describe('song tabs', () => {
  const riff = (id: string, songId: string | undefined, updatedAt: number) => ({ ...riffRecord({ name: id, bpm: 236, notes: [], slots: 8, bar: 8, songId }, undefined, updatedAt), id });

  it('finds the newest tab saved for the song, never a plain riff', () => {
    const all = [riff('a', 'stand-by-me', 1), riff('b', undefined, 9), riff('c', 'stand-by-me', 5), riff('d', 'other', 7)];
    expect(tabFor(all, 'stand-by-me')?.id).toBe('c');
    expect(tabFor(all, 'nope')).toBeUndefined();
    expect('songId' in riff('e', undefined, 1)).toBe(false);
  });

  it('counts a 4/4 chart in eighths and keeps a 6/8 count as it is', () => {
    expect(songTiming({ bpm: 120, beatsPerBar: 4 })).toEqual({ bar: 8, beats: 4, barSeconds: 2 });
    expect(songTiming({ bpm: 120, beatsPerBar: 3 })).toEqual({ bar: 6, beats: 3, barSeconds: 1.5 });
    expect(songTiming({ bpm: 180, beatsPerBar: 6 })).toEqual({ bar: 6, beats: 6, barSeconds: 2 });
  });
});
