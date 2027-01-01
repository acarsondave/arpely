/* What ear training says while it runs: one short line, and at most one under it. */
import { INTERVALS, shapeWords, type Spot } from '../ear/notes';
import type { FindState, LearnState, TellState } from '../ear/stages';
import type { TuneState } from '../ear/tuneHunt';
import { noteName } from '../drills/earPlan';

export type Words = { say: string; sub?: string; tone?: 'right' | 'wrong' | 'nudge'; /** Which way to move, voice or finger. */ go?: 'up' | 'down' };

const frets = (n: number) => `${Math.abs(n)} fret${Math.abs(n) === 1 ? '' : 's'} too ${n > 0 ? 'high' : 'low'}`;
const place = (at: Spot) => `string ${at.string}, fret ${at.fret}`;

export function learnWords(s: LearnState): Words {
  const { question: q, hint, verdict: v } = s;
  const it = INTERVALS[q.interval].short;
  const root = `${noteName(q.rootMidi)}: ${place(q.root)}`;
  switch (s.phase) {
    case 'song':
      return { say: 'Sing along', sub: s.song.name };
    case 'first':
      return { say: 'Listen', sub: root };
    case 'sing-root':
      if (hint === 'sing-first') return { say: 'Sing it first', sub: 'Then play it', tone: 'nudge' };
      if (hint === 'higher' || hint === 'lower') return { say: hint === 'higher' ? 'Go higher' : 'Go lower', sub: root, tone: 'nudge', go: hint === 'higher' ? 'up' : 'down' };
      return { say: 'Sing this note', sub: s.quiet ? root : 'Humming is fine, in any octave' };
    case 'sing-next':
      if (hint === 'sing-first') return { say: `Sing the ${it} first`, sub: 'Then play it', tone: 'nudge' };
      if (hint === 'same-note') return { say: 'Go up from there', sub: `Think of ${s.song.name}`, tone: 'nudge', go: 'up' };
      return { say: `Now sing the ${it}`, sub: s.song.name };
    case 'play-root':
      if (s.fretsOff !== null) return { say: frets(s.fretsOff), sub: root, tone: 'nudge', go: s.fretsOff > 0 ? 'down' : 'up' };
      return { say: s.quiet ? 'Check it on the guitar' : 'Now play the first note', sub: root };
    case 'play-next':
      if (s.fretsOff !== null) return { say: frets(s.fretsOff), sub: shapeWords(q.interval, q.root), tone: 'nudge', go: s.fretsOff > 0 ? 'down' : 'up' };
      return { say: `Now play the ${it}`, sub: s.shape ? shapeWords(q.interval, q.root) : undefined };
    case 'verdict':
      if (v?.right) return { say: 'That’s it', sub: v.guitar === false ? 'Sung right, with a wrong fret on the way' : undefined, tone: 'right' };
      if (!v || v.off === null) return { say: `Here is the ${it}`, sub: s.song.name, tone: 'wrong' };
      return { say: v.off < 0 ? 'You sang too low' : 'You sang too high', sub: v.sang ? `That was a ${INTERVALS[v.sang].short}. Here is the ${it}.` : `Here is the ${it}`, tone: 'wrong' };
  }
}

export function findWords(s: FindState): Words {
  if (s.there) return { say: 'That’s it', tone: 'right' };
  if (s.hint === 'sing-first') return { say: 'Use your voice', sub: 'The guitar comes later', tone: 'nudge' };
  if (s.phase === 'hum') return { say: 'Hum any note', sub: 'Hold it for a second' };
  if (s.playing) return { say: 'Listen' };
  if (s.hint === 'higher') return { say: 'Go higher', tone: 'nudge' };
  if (s.hint === 'lower') return { say: 'Go lower', tone: 'nudge' };
  return { say: 'Sing that note', sub: 'Any octave counts' };
}

/** `same`: every question starts from one note. */
export function tellWords(s: TellState, same: boolean): Words {
  const { short } = INTERVALS[s.question.interval];
  if (s.verdict) return { say: 'Right', sub: s.gut === s.question.interval ? 'So was your first guess' : 'The song got you there', tone: 'right' };
  if (s.verdict === false) return { say: `It was ${s.question.interval === 'P8' ? 'an' : 'a'} ${short}`, sub: 'Listen to the distance', tone: 'wrong' };
  if (s.test) return { say: 'Which one is it?', sub: `${s.n} of ${s.of}. Change it until it moves on.` };
  if (!s.gut) return { say: 'Which one is it?', sub: same ? 'Always the same first note' : 'A new first note each time' };
  return { say: 'Check with the song', sub: 'Then pick again. The same is fine.' };
}

export function tuneWords(s: TuneState): Words {
  const start = s.at === 0 ? `Start on ${place(s.start)}, ${s.place === 0 ? 'first' : 'little'} finger` : undefined;
  if (s.last === 'wrong' && !s.playing) return { say: 'Not that one', sub: s.phase === 'find' || s.recall ? start : undefined, tone: 'nudge' };
  switch (s.phase) {
    case 'pick':
      return { say: 'Pick a tune', sub: 'One you know by heart' };
    case 'hear':
      return { say: 'Listen', sub: `Line ${s.phrase + 1} of ${s.tune.phrases.length}` };
    case 'sing':
      return { say: 'Now you sing it' };
    case 'find':
      return { say: 'Now on the guitar', sub: start };
    case 'got':
      return { say: 'Got it', tone: 'right' };
    case 'whole':
      return s.recall ? { say: 'Play it from memory', sub: start } : { say: 'Now the whole tune', sub: 'From memory' };
    case 'done':
      return { say: s.recall ? 'You still know it' : s.peeked ? 'Found with the tab' : 'Found by ear', tone: 'right' };
  }
}
