import { NO_CHORD, readableLesson } from '../../plan/lessonChart';
import type { Doubt, LessonSong } from '../../store/lessonSong';
import { barNumber, changeChords, chordOf, partWith, sayLength, settle, setCapo, settleChords, setSpeed, type Edit } from './edits';

/*
 * What checking stops at: one question for each doubt the reading left. They are worked out from the doubts each time,
 * so an answer, an edit or an undo can't leave a stale one behind.
 */

export type Answer = { label: string; edit: Edit };
type Of<K extends string> = { kind: K; id: string; doubt: Doubt };
/** `keep` is what the song says now. `even`: two answers compete and neither is the safe one, so neither is the main button. */
type ChordStop = Of<'chord'> & { chords: string[]; ask: string; where: string; why: string; keep: Answer; others: Answer[]; even?: boolean };
/** `asked` is null when no speed was heard. */
type Whole = Of<'speed' | 'capo'> & { ask: string; why: string; keep: Answer | null; others: Answer[] };
export type Stop = ChordStop | Whole | Of<'strum' | 'hear' | 'order' | 'other'>;

const list = (ns: readonly number[]) => (ns.length > 1 ? `${ns.slice(0, -1).join(', ')} and ${ns.at(-1)}` : String(ns[0]));

/** "Chorus, bars 3 to 4", "Chorus, from bars 4 and 12". */
export function whereOf(l: LessonSong, chords: readonly string[]): string {
  const [first = ''] = chords;
  const label = partWith(l, first)?.label ?? '';
  const bars = [...new Set(chords.map((c) => barNumber(l, c)))];
  const lasts = Math.ceil((chordOf(l, first)?.beats ?? 0) / l.beatsPerBar);
  if (bars.length > 1) return `${label}, ${lasts > 1 ? 'from bars' : 'bars'} ${list(bars)}`;
  const from = bars[0] ?? 1;
  return `${label}, ${lasts > 1 ? `bars ${from} to ${from + lasts - 1}` : `bar ${from}`}`;
}

const shown = (name: string | null | undefined) => name ?? NO_CHORD;

const LENGTH_WHY: Record<string, string> = {
  shorter: 'It sounds shorter than the lesson shows.',
  longer: 'It sounds longer than the lesson shows.',
  changed: 'The sound and the lesson disagree on how long.',
  guess: 'The lesson never says how long it lasts.',
};
const CHORD_WHY: Record<string, string> = {
  'not-heard': 'It can’t be heard clearly in the lesson.',
  changed: 'The sound and the lesson disagree here.',
};

/** The lengths most often meant when this one is wrong, for each reason it may be. */
function likely(why: string, beats: number, bar: number): number[] {
  if (why === 'shorter') return [beats / 2, beats - 1];
  if (why === 'longer') return [beats + bar / 2, beats + bar];
  if (why === 'changed') return [beats / 2, beats + bar];
  return [beats / 2, beats * 2];
}

/** One question for chords that are the same thing in the same part. A doubt over different ones is asked about each: one answer would flatten them. */
function chordStops(l: LessonSong, d: Doubt): ChordStop[] {
  const alike = new Map<string, string[]>();
  for (const id of d.chords ?? []) {
    const c = chordOf(l, id);
    const key = JSON.stringify([partWith(l, id)?.id, c?.name, c?.beats]);
    if (c) alike.set(key, [...(alike.get(key) ?? []), id]);
  }
  return [...alike.values()].flatMap((chords) => chordStop(l, d, chords, alike.size > 1 ? `${d.id}:${chords[0]}` : d.id) ?? []);
}

function chordStop(l: LessonSong, d: Doubt, chords: string[], id: string): ChordStop | null {
  const now = chordOf(l, chords[0]);
  if (!now) return null;
  const base = { kind: 'chord' as const, id, doubt: d, chords, where: whereOf(l, chords) };
  const right = (l2: LessonSong) => settleChords(l2, d.id, chords);
  const name = shown(now.name);
  if (d.about === 'chord') {
    const names = [...new Set([d.heard, ...(d.options ?? []).map((o) => o.name)].filter((n): n is string => !!n && n !== now.name))];
    const others = names.map((n) => ({ label: n, edit: (x: LessonSong) => right(changeChords(x, chords, { name: n })) }));
    const keep = { label: `${name} is right`, edit: right };
    if (d.why === 'heard' && d.heard && names[0] === d.heard) return { ...base, ask: `${name} or ${d.heard}?`, why: `The lesson shows ${name}. It sounds more like ${d.heard}.`, keep, others, even: true };
    return { ...base, ask: `Is it ${name}?`, why: CHORD_WHY[d.why] ?? d.said, keep, others };
  }
  const say = (beats: number) => sayLength(beats, l.beatsPerBar);
  const given = (d.options ?? []).flatMap((o) => o.beats ?? []);
  const lengths = [...new Set(given.length ? given : likely(d.why, now.beats, l.beatsPerBar))].filter((n) => n >= 0.5 && n !== now.beats);
  return {
    ...base,
    ask: `${name} for ${say(now.beats)}?`,
    why: LENGTH_WHY[d.why] ?? d.said,
    keep: { label: `${say(now.beats)} is right`, edit: right },
    others: lengths.map((beats) => ({ label: say(beats), edit: (x) => right(changeChords(x, chords, { beats })) })),
  };
}

function speedStop(l: LessonSong, d: Doubt): Whole {
  const base = { kind: 'speed' as const, id: d.id, doubt: d };
  const others = (d.options ?? []).flatMap((o) => (o.bpm && Math.round(o.bpm) !== Math.round(l.bpm ?? 0) ? [{ label: `${Math.round(o.bpm)} bpm`, edit: (x: LessonSong) => setSpeed(x, o.bpm ?? 0) }] : []));
  if (l.bpm === null) return { ...base, ask: 'How fast is it?', why: 'No steady playing was heard in the lesson. Tap along with it.', keep: null, others };
  const bpm = Math.round(l.bpm);
  const why = d.why === 'strumming' ? 'Measured from the strumming, which can be off. Tap along to check.' : d.why === 'varies' ? 'The teacher plays it at different speeds.' : d.said;
  return { ...base, ask: `Is it ${bpm} bpm?`, why, keep: { label: `${bpm} bpm is right`, edit: (x) => settle(x, d.id) }, others };
}

const sayCapo = (fret: number) => (fret ? `Fret ${fret}` : 'No capo');
function capoStop(l: LessonSong, d: Doubt): Whole {
  const why = d.why === 'never-said' ? 'The lesson never says where the capo goes.' : d.why === 'heard' ? 'It sounds like another fret than the lesson’s shapes give.' : d.said;
  const others = (d.options ?? []).flatMap((o) => (o.capo !== undefined && o.capo !== l.capo ? [{ label: sayCapo(o.capo), edit: (x: LessonSong) => setCapo(x, o.capo ?? 0) }] : []));
  return { kind: 'capo', id: d.id, doubt: d, ask: l.capo ? `Capo on fret ${l.capo}?` : 'No capo?', why, keep: { label: `${sayCapo(l.capo)} is right`, edit: (x) => settle(x, d.id) }, others };
}

/** Only answers that leave a song this version can open, each once: what is offered comes from the reading, which may hold anything. */
function sound<S extends ChordStop | Whole>(l: LessonSong, s: S): S {
  const others = s.others.filter((o, i) => s.others.findIndex((x) => x.label === o.label) === i && readableLesson(o.edit(l)));
  return { ...s, others };
}

/** A doubt this version has no question for is still shown, in its own words. */
function stopsFor(l: LessonSong, d: Doubt): Stop[] {
  const plain = (kind: 'strum' | 'hear' | 'order' | 'other'): Stop[] => [{ kind, id: d.id, doubt: d }];
  if (d.about === 'chord' || d.about === 'length') {
    const stops = chordStops(l, d).map((s) => sound(l, s));
    return stops.length ? stops : plain('other');
  }
  if (d.about === 'speed') return [sound(l, speedStop(l, d))];
  if (d.about === 'capo') return [sound(l, capoStop(l, d))];
  if (d.about === 'strum' && d.why === 'missing' && l.strums.some((s) => s.id === d.strum)) return plain('strum');
  if (d.about === 'strum' && l.strums.some((s) => s.id === d.strum && s.slots)) return plain('hear');
  if (d.about === 'order') return plain('order');
  return plain('other');
}

/** Speed first, since every length is judged against it; the order last, once the parts are known to be right. */
const TURN: Stop['kind'][] = ['speed', 'capo', 'chord', 'strum', 'hear', 'other', 'order'];

export function stopsOf(l: LessonSong): Stop[] {
  const place = new Map(l.sections.flatMap((p) => p.chords).map((c, i) => [c.id, i]));
  const rank = (s: Stop) => TURN.indexOf(s.kind) * 1e6 + (s.kind === 'chord' ? (place.get(s.chords[0] ?? '') ?? 0) : 0);
  return l.doubts
    // One part has no order to get wrong.
    .filter((d) => d.about !== 'order' || l.sections.length > 1)
    .flatMap((d) => stopsFor(l, d))
    .sort((a, b) => rank(a) - rank(b));
}
