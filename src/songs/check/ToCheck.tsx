import { Link } from '../../app/router';
import { isLesson } from '../../plan/lessonChart';
import { useMySongs } from '../../plan/savedSongs';
import type { LessonSong } from '../../store/lessonSong';
import { editPath } from '../search';
import { stopsOf } from './stops';

/** The strings a lesson is played on, when they aren't the usual ones: its shapes sound wrong on any others. */
export const sayTuning = ({ tuning }: LessonSong) => (tuning === 'standard' ? '' : `Tuned to ${tuning}`);

function useLesson(id: string) {
  const song = useMySongs().byId.get(id);
  return song && isLesson(song) ? song : null;
}

/** How many questions a song still has open. */
export function useToCheck(id: string): number {
  const song = useLesson(id);
  return song ? stopsOf(song).length : 0;
}

/** Under a song's title: an unusual tuning, and how much is still unsure. The song plays meanwhile, but shouldn't pass for certain. */
export function LessonNote({ id }: { id: string }) {
  const song = useLesson(id);
  const n = useToCheck(id);
  const tuned = song && sayTuning(song);
  return (
    <>
      {tuned && <p className="text-footnote text-label2">{tuned}</p>}
      {n > 0 && (
        <Link to={editPath(id)} className="inline-flex min-h-6 items-center text-footnote font-semibold text-tint-text">
          {n === 1 ? '1 thing' : `${n} things`} to check
        </Link>
      )}
    </>
  );
}
