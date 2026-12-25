/**
 * A song read from a lesson video. It is written as the lesson teaches it: parts, each a row of chords with their
 * lengths, and the order the parts are played in. Bars are cut from it when it is shown (src/plan/lessonChart.ts), so
 * one corrected length moves everything after it, the way the music would.
 *
 * It shares the `songs` store with charts written in the editor. A version from before this format keeps such a song,
 * syncs it and says it can't be read: its checks want a `sections` list to keep a record, and `bars` and a `strum` to
 * open one. So `sections` stays, and neither of the others may be added here.
 *
 * A field this version doesn't know must survive an edit: change a copy of the stored song, never build one afresh.
 */
export type LessonSong = {
  id: string;
  format: 2;
  title: string;
  /** Empty when the lesson doesn't say. */
  artist: string;
  /** 0 for none. */
  capo: number;
  /** As measured, unrounded; null when no speed was heard. */
  bpm: number | null;
  beatsPerBar: number;
  /** `standard`, or the six notes low to high: `D A D G B E`. */
  tuning: string;
  strums: LessonStrum[];
  sections: LessonPart[];
  /** Part ids as played; empty when the lesson doesn't give the order. */
  order: string[];
  /** What the reading wasn't sure of and nobody has settled yet. */
  doubts: Doubt[];
  /** How many questions the doubts came to at first, so checking can say "2 of 4" days later. Gone once all are answered. */
  asked?: number;
  /** What was worked out rather than taught, in plain sentences. */
  notes: string[];
  lesson: { id: string; title: string; by: string; seconds: number };
  /** The recording to play along to, as on any song. */
  youtubeId?: string;
  /**
   * Read, but not yet looked over and saved: it waits among the imports, not in Songs. A mark on the song and not a
   * record of its own, since a chart that became a separate song could come back from another device as both.
   */
  draft?: true;
  updatedAt: number;
};

/**
 * One lesson someone asked to import, from the moment its link is pasted. Its id is the song's too. Once the chart is
 * stored or the lesson removed the record stays, with `ended`: a computer that offers the same lesson again is then
 * recognised, on every device.
 */
export type ImportRecord = {
  id: string;
  link: string;
  video?: { id: string; title: string; by: string; seconds: number | null };
  /** Where it stands in the list, lowest first. Not a position: a lesson moved between two others gets a number between theirs. */
  place: number;
  ended?: 'stored' | 'removed';
  /** When a person last added, moved, removed or put it back. */
  updatedAt: number;
  /** What a computer last said about it, timed apart: news of its progress must not undo what a person did meanwhile. */
  last?: { state: string; computer: { id: string; name: string }; at: number };
};

export type LessonStrum = {
  id: string;
  name: string;
  /** One symbol a step (D, U, X, -), evenly over `bars` bars; empty when it isn't known, or is picked. */
  slots: string;
  bars: number;
  /** Taught as another way to play it, not used by a part. */
  alternative?: boolean;
  picking?: string;
};

export type LessonPart = {
  id: string;
  label: string;
  /** Seconds into the lesson where its first downbeat falls. */
  at?: number;
  /** A strum's id. */
  strum: string | null;
  chords: LessonChord[];
};

export type LessonChord = {
  id: string;
  /** As a player writes it, whether or not there is a diagram for it; null for silence. */
  name: string | null;
  beats: number;
  at?: number;
};

export type Doubt = {
  id: string;
  /** chord, length, speed, capo, strum, order or other; an unknown one is shown by what it `said`. */
  about: string;
  why: string;
  /** The doubt as one plain sentence. */
  said: string;
  chords?: string[];
  strum?: string;
  heard?: string;
  part?: string;
  /** Likely answers, best first. */
  options?: { name?: string; beats?: number; bpm?: number; capo?: number; slots?: string }[];
};
