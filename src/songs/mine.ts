import type { UserSong } from '../store/db';
import type { ChordName } from '../store/chords';
import { hasRepeat, recounted, settled, withChord, type Chorded } from '../plan/barChords';
import type { Song } from '../plan/songs';
import { MINE_PREFIX } from './search';
import { strumFor } from './strum';
import { youtubeIdOf } from './timings';

/*
 * Songs written in the chart editor: the draft's pure edits (tested without a DOM) and the check that decides
 * whether a draft can be saved. saveSong.ts writes them.
 */

export type Beats = UserSong['beatsPerBar'];
type DraftBar = UserSong['sections'][number]['bars'][number] & Pick<Chorded<ChordName>, 'was'>;
type DraftSection = { label: string; bars: DraftBar[] };

/** What the editor holds: a song before it is saved. The link stays as typed until save reads it. */
export type Draft = {
  id: string | null;
  title: string;
  artist: string;
  capo: number;
  bpm: number;
  beatsPerBar: Beats;
  strum: string;
  sections: DraftSection[];
  link: string;
};

export const CAPO = { min: 0, max: 9 } as const;
export const BPM = { min: 40, max: 220 } as const;
const clamp = (n: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, n));

/** Downs on the beats: the strum a new song starts from, until a bar says otherwise. */
const plainStrum = (beats: Beats) => (beats === 6 ? 'D--D--' : 'D-'.repeat(beats));

/** The slot's next stroke when tapped: down, up, slap, rest, round again. */
const cycleStroke = (s: string) => (s === 'D' ? 'U' : s === 'U' ? 'X' : s === 'X' ? '-' : 'D');
function tapped(strum: string, slot: number) {
  const strokes = [...strum];
  strokes[slot] = cycleStroke(strokes[slot] ?? '-');
  return strokes.join('');
}

/** Section labels left blank are named by position, as their placeholder already showed. */
export const sectionName = (s: DraftSection, i: number) => s.label.trim() || `Section ${i + 1}`;

export function newDraft(): Draft {
  return { id: null, title: '', artist: '', capo: 0, bpm: 90, beatsPerBar: 4, strum: plainStrum(4), sections: [{ label: '', bars: [] }], link: '' };
}

export function draftOf(u: UserSong): Draft {
  const { id, title, artist, capo, bpm, beatsPerBar, strum, youtubeId } = u;
  return { id, title, artist, capo, bpm, beatsPerBar, strum, sections: u.sections.map((s) => ({ ...s, bars: s.bars.map((b) => ({ ...b })) })), link: youtubeId ? `youtu.be/${youtubeId}` : '' };
}

const mapSection = (d: Draft, si: number, f: (s: DraftSection) => DraftSection): Draft => ({ ...d, sections: d.sections.map((s, i) => (i === si ? f(s) : s)) });

function move<T>(list: readonly T[], from: number, by: number): T[] {
  const to = from + by;
  if (to < 0 || to >= list.length) return [...list];
  const out = [...list];
  const [item] = out.splice(from, 1);
  if (item !== undefined) out.splice(to, 0, item);
  return out;
}

export const setCapo = (d: Draft, capo: number): Draft => ({ ...d, capo: clamp(capo, CAPO) });
export const setBpm = (d: Draft, bpm: number): Draft => ({ ...d, bpm: clamp(bpm, BPM) });

/** A new time signature resets the song's strum; bar strums written for the old count no longer fit, so they go. Chords keep their place in the bar. */
export function setBeats(d: Draft, beatsPerBar: Beats): Draft {
  if (beatsPerBar === d.beatsPerBar) return d;
  return { ...d, beatsPerBar, strum: plainStrum(beatsPerBar), sections: d.sections.map((s) => ({ ...s, bars: s.bars.map((b) => recounted(withStrum(b, undefined, ''), d.beatsPerBar, beatsPerBar)) })) };
}

export const renameSection = (d: Draft, si: number, label: string) => mapSection(d, si, (s) => ({ ...s, label }));
export const addBar = (d: Draft, si: number, chord: ChordName) => mapSection(d, si, (s) => ({ ...s, bars: [...s.bars, { chord }] }));
export const setChord = (d: Draft, si: number, bi: number, beat: number, chord: ChordName) => mapSection(d, si, (s) => ({ ...s, bars: s.bars.map((b, i) => (i === bi ? withChord(b, beat, chord) : b)) }));
/** Folds away chords that repeat the one before: they stay only while one beat's chords are being tapped through, which may pass one. */
export const settle = (d: Draft): Draft => ({ ...d, sections: d.sections.map((s) => ({ ...s, bars: s.bars.map((b) => (hasRepeat(b) ? settled(b) : b)) })) });
export const moveBar = (d: Draft, si: number, bi: number, by: number) => mapSection(d, si, (s) => ({ ...s, bars: move(s.bars, bi, by) }));
export const removeBar = (d: Draft, si: number, bi: number) => mapSection(d, si, (s) => ({ ...s, bars: s.bars.filter((_, i) => i !== bi) }));

/** The bar with this strum, kept on the bar only while it differs from the song's. */
function withStrum(bar: DraftBar, strum: string | undefined, song: string): DraftBar {
  const next = { ...bar };
  if (strum === undefined || strum === song) delete next.strum;
  else next.strum = strum;
  return next;
}

/** Taps one slot of a bar's strum; a bar that ends up matching the song's strum stops carrying its own. */
export function tapStroke(d: Draft, si: number, bi: number, slot: number): Draft {
  return mapSection(d, si, (s) => ({
    ...s,
    bars: s.bars.map((b, i) => (i === bi ? withStrum(b, tapped(b.strum ?? d.strum, slot), d.strum) : b)),
  }));
}

/** Taps one slot of the song's strum. A bar's own strum stays put: tapping round to a slap may pass through it. */
export const tapSongStroke = (d: Draft, slot: number): Draft => ({ ...d, strum: tapped(d.strum, slot) });

export const addSection = (d: Draft): Draft => ({ ...d, sections: [...d.sections, { label: '', bars: [] }] });
export const moveSection = (d: Draft, si: number, by: number): Draft => ({ ...d, sections: move(d.sections, si, by) });
export function duplicateSection(d: Draft, si: number): Draft {
  const s = d.sections[si];
  if (!s) return d;
  const sections = [...d.sections];
  sections.splice(si + 1, 0, { ...s, bars: s.bars.map((b) => ({ ...b })) });
  return { ...d, sections };
}
/** The last section can't go: a song always has somewhere to put a bar, so it empties instead. */
export function removeSection(d: Draft, si: number): Draft {
  const sections = d.sections.filter((_, i) => i !== si);
  return { ...d, sections: sections.length ? sections : [{ label: '', bars: [] }] };
}

/** Why the draft can't be saved yet, field by field; empty when it can. */
export function problems(d: Draft): { title?: string; bars?: string; link?: string } {
  const out: { title?: string; bars?: string; link?: string } = {};
  if (!d.title.trim()) out.title = 'Give the song a title';
  if (!d.sections.some((s) => s.bars.length)) out.bars = 'Add at least one bar';
  if (d.link.trim() && !youtubeIdOf(d.link)) out.link = 'That isn’t a YouTube link';
  return out;
}

/** The draft as stored. Throws when it has problems: the screen disables Save first, so reaching here is a bug. */
export function finish(d: Draft, now: number): UserSong {
  const issues = Object.values(problems(d));
  if (issues.length) throw new Error(`Song can't be saved: ${issues.join('; ')}`);
  const youtubeId = youtubeIdOf(d.link) ?? undefined;
  return {
    id: d.id ?? `${MINE_PREFIX}${crypto.randomUUID().slice(0, 8)}`,
    title: d.title.trim(),
    artist: d.artist.trim(),
    capo: d.capo,
    bpm: d.bpm,
    beatsPerBar: d.beatsPerBar,
    strum: d.strum,
    // Empty sections hold nothing to play; they are dropped rather than charted as silence.
    sections: d.sections.flatMap((s, i) => (s.bars.length ? [{ label: sectionName(s, i), bars: s.bars.map((b) => withStrum(settled(b), b.strum, d.strum)) }] : [])),
    ...(youtubeId ? { youtubeId } : {}),
    updatedAt: now,
  };
}

/** A built-in song as the editor opens it: every strum written out slot for slot, so each count can be tapped. */
export function editable(song: Song<ChordName>): UserSong {
  const strum = strumFor(song).strokes.join('');
  return {
    id: song.id,
    title: song.title,
    artist: song.artist,
    capo: song.capo ?? 0,
    bpm: song.bpm,
    beatsPerBar: song.beatsPerBar as Beats,
    strum,
    sections: song.sections.map((s) => ({ label: s.label, bars: s.bars.map((b) => withStrum(b, b.strum && strumFor(song, b.strum).strokes.join(''), strum)) })),
    ...(song.youtubeId ? { youtubeId: song.youtubeId } : {}),
    updatedAt: 0,
  };
}
