// The cases for finding a tune. Shared word for word by Daily Fret and Arpely, where they are part of cases.ts: here a file has a length limit.
import { TUNES, TuneFollower } from './notes';
import { addRuns, today, type EarRun, type Part } from './path';
import { DAY, MONDAY, START, ok, room, same } from './caseKit';
import { TuneHunt } from './tuneHunt';

export const MARY: Part = { kind: 'tune', tune: 'mary', place: 0, level: 0, seconds: 300, why: '' };
export const tuneCases: readonly (readonly [string, () => void])[] = [
  ['a tune, phrase by phrase: heard, sung unmarked, found, then the whole of it without the tab', () => {
    const r = room(), hunt = new TuneHunt(r.io, MARY), { notes } = TUNES[0]!, seen: string[] = [];
    hunt.subscribe(() => { const s = `${hunt.state.phase}${hunt.state.phrase}`; if (seen.at(-1) !== s) seen.push(s); });
    hunt.start(); same([hunt.state.phase, r.played.length], ['pick', 0], 'the tune is his choice');
    hunt.choose('mary'); same(r.played[0]!.notes.map((n) => n.midi), notes.slice(0, 7).map((n) => 60 + n));
    r.wait(5); same(hunt.state.phase, 'sing');
    r.pick(60); r.pick(61); same([hunt.state.at, hunt.state.last], [0, null], 'singing is not marked');
    r.wait(6); same(hunt.state.phase, 'find');
    for (const n of notes.slice(0, 7)) r.pick(60 + n);
    same([hunt.state.phase, hunt.state.best], ['got', 7]);
    for (let i = 7; i < 26;) { r.wait(12); same([hunt.state.phase, hunt.state.at], ['find', i]); for (; hunt.state.phase === 'find'; i++) r.pick(60 + notes[i]!); }
    r.wait(4); same([hunt.state.phase, hunt.state.at, hunt.state.best], ['whole', 0, 26]);
    for (const n of notes) r.pick(60 + n);
    same([hunt.state.phase, hunt.run(1)!.right, hunt.run(1)!.peeked, hunt.run(1)!.recall], ['done', 26, undefined, undefined]);
    same(seen.filter((_, i) => i < 5 || i > 16), ['pick0', 'hear0', 'sing0', 'find0', 'got0', 'whole3', 'done3']);
  }],
  ['a tune: the phrase again, and what he has so far, without losing the place', () => {
    const r = room(), hunt = new TuneHunt(r.io, MARY);
    hunt.choose('mary'); r.wait(12); r.pick(60); r.pick(58); r.pick(56);
    hunt.again(); same([hunt.state.replaying, r.played.at(-1)!.notes.length], [true, 7]); r.wait(5);
    hunt.mine(); same(r.played.at(-1)!.notes.map((n) => n.midi), [60, 58, 56]); r.wait(5);
    same([hunt.state.phase, hunt.state.at, hunt.state.replaying, hunt.run(1)!.replays], ['find', 3, false, 2]);
    hunt.show(); same([hunt.state.shown, hunt.run(1)!.peeked], [true, true]);
  }],
  ['in a phrase, a first note heard an octave off, or a change of octave, never leaves him stuck', () => {
    const start = () => { const f = new TuneFollower(TUNES[0]!, 60); f.within(0, 7); return f; };
    const play = (f: TuneFollower, by: number, ...n: number[]) => n.map((x) => f.hear(60 + by + x));
    const off = start(); play(off, 12, 0); same(play(off, 0, 0, -2, -4, -2, 0, 0, 0).at(-1), 'right'); ok(off.done, 'after it was heard an octave off');
    const on = start(); play(on, 12, 0); play(on, 0, -2); play(on, 0, 0, -2, -4, -2, 0, 0, 0); ok(on.done, 'after a note refused');
    const moves = start(); play(moves, 0, 0, -2, -4, -2, 0);
    same([play(moves, 12, 0, -2, -4), moves.at], [['wrong', 'wrong', 'again'], 5], 'what he found stays');
    play(moves, 12, -2, 0, 0, 0); ok(moves.done, 'in the other octave');
  }],
  ['in a phrase, playing up to the next note is neither wrong nor right', () => {
    const t = TUNES[1]!, f = new TuneFollower(t, 60), play = (...n: number[]) => n.map((x) => f.hear(60 + x));
    f.within(0, 7); play(0, 0, 7, 7, 9, 9); same(f.at, 6);
    same([play(0, 0, 7), f.at], [['again', 'again', 'again'], 6], 'the seventh note is a 7 too: it is not found yet');
    same([play(7, 9, 9, 7), f.done], [['again', 'again', 'again', 'right'], true]);
    f.within(7, 14); same([play(5, 5, 3), f.at], [['right', 'right', 'wrong'], 9]);
    play(4, 4, 2, 2, 0); same([f.at, f.done], [14, true], 'a phrase ends with the tune');
  }],
  ['in a phrase, only notes he played are found, wherever he starts again', () => {
    for (const t of TUNES) t.phrases.reduce((from, size) => {
      const line = t.notes.slice(from, from + size);
      for (const by of [0, 12, -12]) for (let found = 0; found < size; found++) {
        const f = new TuneFollower(t, 60), heard = new Set<number>(), at = `${t.id} ${from} ${by} ${found}`;
        const play = (n: number, o: number) => { f.hear(60 + o + n); heard.add(o + n); ok(t.notes.slice(from, f.at).every((x) => heard.has(x) || heard.has(by + x)), `${at}: gives a note away`); };
        f.hear(60); f.within(from, from + size); // the octave is known from the line before
        line.slice(0, found).forEach((n) => play(n, 0));
        for (let go = 0; go < 2 && !f.done; go++) for (const n of line) if (!f.done) play(n, by);
        ok(f.done, `${at}: stuck`);
      }
      return from + size;
    }, 0);
    const at = (t: number, from: number, to: number, ...n: number[]) => { const f = new TuneFollower(TUNES[t]!, 60); f.hear(60); f.within(from, to); n.forEach((x) => f.hear(60 + x)); return f.at; };
    same([at(0, 0, 7, 0, -2, -4, 0), at(2, 0, 6, 0, 0, 0), at(2, 6, 12, 0, 0, 2, 0, 5)], [3, 2, 10], 'the next note stays his to find');
    same([at(0, 20, 26, 0, -2, -2, 0, 0, -2, -4), at(0, 20, 26, -2, -2)], [26, 20], 'going on from his last note, and a line that starts like the end of the one before');
  }],
  ['in the whole tune, starting over works from anywhere, and only what he played is written', () => {
    // The longest start of the tune that he has played in one go.
    const inOneGo = (notes: readonly number[], played: readonly number[]) => Math.max(...played.map((_, i) => { let n = 0; while (n < notes.length && played[i + n] === notes[n]) n++; return n; }));
    for (const t of TUNES) for (const by of [0, 12, -12]) for (let had = 0; had < t.notes.length; had++) for (let lost = -1; lost < t.notes.length; lost++) {
      const f = new TuneFollower(t, 60), played: number[] = [], at = `${t.id} ${by} ${had} lost ${lost}`, before = t.notes.slice(0, had);
      // Starting over two notes before the end can sound like the end, with one repeat run together. In another octave his notes can be others of the tune.
      const ends = () => f.done && played.length >= t.notes.length - 1;
      const play = (n: number, o: number) => { if (f.done) return; played.push(n); f.hear(60 + o + n); ok(by !== 0 || lost >= 0 || ends() || f.at <= inOneGo(t.notes, played), `${at}: ${f.at} written after ${played.join(' ')}`); };
      before.forEach((n) => play(n, 0)); t.notes.forEach((n, i) => i !== lost && play(n, by));
      ok(lost >= 0 || f.done, `${at}: starting over didn't work`);
      t.notes.forEach((n) => play(n, by)); ok(f.done, `${at}: a lost note cost him more than one more try`);
    }
    const back = new TuneFollower(TUNES[0]!, 60), said = [0, -2, -4, 0, -2, -4, -2].map((n) => back.hear(60 + n));
    same([said, back.at], [['right', 'right', 'right', 'again', 'again', 'again', 'right'], 4], 'what he has stays, and he goes on from there');
    const ends = (t: number, ...n: number[]) => { const f = new TuneFollower(TUNES[t]!, 60); n.forEach((x) => f.hear(60 + x)); return f.at; }, mary = TUNES[0]!.notes;
    for (const slip of [0, -4, 3]) same(ends(0, ...mary.slice(0, 22), slip, ...mary.slice(22)), 26, `playing on after a slip to ${slip}, where the end sounds like the start`);
    for (const had of [12, 14]) same(ends(0, ...mary.slice(0, had), ...mary.slice(0, 7), ...mary.slice(8, 11)), had, 'started over with a note lost: the rest of the tune is not filled in');
    same(ends(2, 0, 0, 2, 0, 5, 4, 0, 0, 2, 5, 4, 0, 0, 0), 10, 'the next note struck until it counts');
    same(ends(3, 12, ...TUNES[3]!.notes.slice(1)), 14, 'played on after the first note was heard an octave off');
  }],
  ['a note the microphone lost costs him no wrong ones after it, and a really wrong note is still wrong', () => {
    for (const t of TUNES) for (const by of [0, 12, -12]) t.notes.forEach((_, lost) => {
      const f = new TuneFollower(t, 60), at = `${t.id} ${by} lost ${lost}`;
      t.notes.forEach((n, i) => i === lost || f.done || ok(f.hear(60 + by + n) !== 'wrong', `${at}: note ${i} is called wrong`));
      for (let n = 0; !f.done && n < 2 * t.notes.length; n++) f.hear(60 + by + t.notes[f.at]!);
      ok(f.done, `${at}: he can't go on from where the tab stands`);
    });
    const f = new TuneFollower(TUNES[0]!, 60), said = [0, -2, -2, 0, 0, 3, -4].map((n) => f.hear(60 + n));
    same([said, f.at], [['right', 'right', 'again', 'again', 'again', 'wrong', 'right'], 3], 'the tab waits for the lost -4');
  }],
  ['the last tune opens the next day, from memory, until it has come back whole', () => {
    const found: EarRun = { at: MONDAY, kind: 'tune', tune: 'mary', place: 0, right: 26, asked: 26 }, log = addRuns({}, [...START, found]);
    const plan = (l: typeof log, day: number, sec = 600) => today(l, MONDAY + day * DAY, sec).map((p) => [p.kind, p.recall ?? false, p.tune, p.seconds]);
    same(plan(log, 0)[0]![0], 'learn', 'not on the same day');
    same(plan(log, 1), [['tune', true, 'mary', 60], ['learn', false, undefined, 270], ['tune', false, 'twinkle', 270]]);
    same([plan(log, 1, 180).length, plan(log, 1, 60)[0]![1]], [2, false]);
    const r = room(), hunt = new TuneHunt(r.io, { ...MARY, recall: true });
    hunt.start(); same([hunt.state.phase, r.played[0]!.notes.length], ['whole', 1]);
    for (const n of TUNES[0]!.notes.slice(0, 9)) r.pick(60 + n);
    const run = hunt.run(MONDAY + DAY)!; same([run.recall, run.right, hunt.state.fitted], [true, 9, 9]);
    const tried = addRuns(log, [run]), first = (l: typeof log, day: number) => { const [kind, recall, tune] = plan(l, day)[0]!; return recall ? tune : kind; };
    same([first(tried, 1), first(tried, 2)], ['learn', 'mary'], 'nine notes of it: again, but not on the same day');
    const more = addRuns(tried, [{ ...found, at: MONDAY + DAY + 1, tune: 'twinkle', right: 14, asked: 14 }]);
    same(first(more, 2), 'twinkle', 'the newest first');
    const knew = addRuns(more, [{ at: MONDAY + 2 * DAY, kind: 'tune', tune: 'twinkle', place: 0, right: 14, asked: 14, recall: true }]);
    same([first(knew, 2), first(knew, 3)], ['learn', 'mary'], 'then the one still owed');
    same(first(addRuns(knew, [{ ...run, at: MONDAY + 3 * DAY, right: 26 }]), 4), 'learn', 'played whole, it is not asked for again');
  }],
  ['without a microphone he says each phrase himself', () => {
    const r = room(false), hunt = new TuneHunt(r.io, MARY);
    hunt.choose('twinkle'); same([hunt.state.tune.id, hunt.state.quiet], ['twinkle', true]);
    for (const best of [7, 14]) { r.wait(12); hunt.mark(); same(hunt.state.best, best); }
    r.wait(4); hunt.mark(); same([hunt.state.phase, hunt.run(1)!.right, hunt.run(1)!.quiet], ['done', 14, true]);
  }],
  ['the phrases of every tune add up to it', () => { for (const t of TUNES) same(t.phrases.reduce((a, b) => a + b, 0), t.notes.length, t.id); }],
];
