import type { SavedSong } from '../../store/db';
import type { LessonSong } from '../../store/lessonSong';
import { sameEdit } from '../sameEdit';
import { isLesson, readableLesson, undraft } from '../../plan/lessonChart';
import { NewerEdit, Refused, saveSong } from '../saveSong';
import type { Edit } from './edits';
import { stopsOf } from './stops';

type State = {
  song: LessonSong;
  /** Songs to go back to, the last one first to return. `visit` joins the changes made in one go into one step. */
  past: readonly { song: LessonSong; visit: string }[];
  /** The last change is on screen but not on this device. */
  unsaved: boolean;
  /** An edit from somewhere else that came in over answers given here. Nothing is saved until one of them is picked. */
  newer: LessonSong | null;
  /** How many times a copy from elsewhere took this one's place: what was open is then about another song. */
  adopted: number;
};

/**
 * One song being checked. Every answer is kept as it is given: there is no Save to forget, and closing the page loses
 * nothing. Answers are written one after another, each against the copy the one before it left.
 */
export class Checking {
  state: State;
  /** The copy on this device, as last written or read. */
  stored: LessonSong;
  private writing: LessonSong | null = null;
  private saving: Promise<void> | null = null;
  private listeners = new Set<() => void>();
  private write: (song: SavedSong, from: SavedSong) => Promise<void>;

  constructor(song: LessonSong, write = saveSong) {
    this.stored = song;
    this.write = write;
    this.state = { song, past: [], unsaved: false, newer: null, adopted: 0 };
  }

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  };
  private set(next: Partial<State>) {
    this.state = { ...this.state, ...next };
    this.listeners.forEach((l) => l());
  }

  /** Whether everything answered is on this device. */
  kept = () => this.stored === this.state.song;

  /** Changes made under one `visit` are undone together. One that would leave a song nothing can open is not made. */
  change = (edit: Edit, visit = '') => {
    const { song, past, newer } = this.state;
    const next = edit(song);
    if (newer || JSON.stringify(next) === JSON.stringify(song) || !readableLesson(next)) return;
    this.set({ past: visit && past.at(-1)?.visit === visit ? past : [...past, { song, visit }] });
    this.keep(counted(next, song));
  };

  undo = () => {
    const last = this.state.past.at(-1);
    if (!last || this.state.newer) return;
    this.set({ past: this.state.past.slice(0, -1) });
    this.keep(last.song);
  };

  /** Dated after the copy it replaces even if that one's clock ran ahead, or sync would bring that one back. */
  private keep(song: LessonSong) {
    this.set({ song: { ...song, updatedAt: Math.max(Date.now(), this.state.song.updatedAt + 1, this.stored.updatedAt + 1) } });
    void this.save();
  }

  /** Settles once every answer is written, or one couldn't be. */
  save = (): Promise<void> => (this.kept() || this.state.newer ? Promise.resolve() : (this.saving ??= this.writeAll()));

  private async writeAll() {
    try {
      while (!this.state.newer && !this.kept()) {
        const song = this.state.song;
        this.writing = song;
        await this.write(song, this.stored);
        this.stored = song;
        if (this.state.unsaved) this.set({ unsaved: false });
      }
    } catch (e) {
      if (e instanceof NewerEdit && e.stored && isLesson(e.stored)) this.meet(e.stored);
      // Any other refusal has changed the saved list, and the screen with it.
      else if (!(e instanceof Refused)) this.set({ unsaved: true });
    } finally {
      this.writing = null;
      this.saving = null;
    }
  }

  /** The saved list's copy of the song, whenever it changes: usually the answer just given, sometimes another device's edit. */
  arrived = (saved: LessonSong) => {
    const mine = [this.stored, this.writing, this.state.newer].some((s) => s && sameEdit(s, saved));
    // An older copy is a slow read of what was here before: sync only ever brings a newer one, or the song saved from this chart.
    if (!mine && (saved.updatedAt >= this.stored.updatedAt || (this.stored.draft && !saved.draft))) this.meet(saved);
  };

  /** Another edit is what this device holds. With answers given here the reader picks; with none it is simply shown. */
  private meet(other: LessonSong) {
    if (this.state.past.length || !this.kept()) return this.set({ newer: other });
    this.adopt(other);
  }
  private adopt(other: LessonSong) {
    this.stored = other;
    this.set({ song: other, past: [], newer: null, unsaved: false, adopted: this.state.adopted + 1 });
  }

  takeNewer = () => {
    const { newer } = this.state;
    if (newer) this.adopt(newer);
  };
  keepMine = () => {
    const { newer, song, past } = this.state;
    if (!newer) return;
    this.stored = newer;
    // Saved on another device meanwhile: these answers go into that song, and neither they nor an undo make a chart to check of it again.
    const as = newer.draft ? (l: LessonSong) => l : undraft;
    this.set({ newer: null, past: past.map((p) => ({ ...p, song: as(p.song) })) });
    this.keep(as(song));
  };
}

/** The song with the number of questions it began with, for as long as any is left. */
function counted(next: LessonSong, before: LessonSong): LessonSong {
  const { asked, ...song } = next;
  const left = stopsOf(next).length;
  return left ? { ...song, asked: Math.max(asked ?? 0, stopsOf(before).length, left) } : song;
}
