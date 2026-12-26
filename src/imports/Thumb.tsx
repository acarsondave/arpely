import { useState } from 'react';
import { YoutubeLogo } from '../ui/icons';
import lesson from './lesson.webp';

/** A lesson's own picture, or YouTube's mark where there is none. */
export function Thumb({ video, small = false }: { video: string | null; small?: boolean }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden ${small ? 'h-8 w-14 rounded-lg' : 'h-12 w-20 rounded-xl'} bg-cell2 text-label2 @max-[14rem]:hidden`} aria-hidden>
      {video && !broken ? <img src={`https://i.ytimg.com/vi/${video}/mqdefault.jpg`} alt="" className="size-full object-cover" onError={() => setBroken(true)} /> : <YoutubeLogo size={22} />}
    </span>
  );
}

/** Any lesson that shows its chords on screen. */
export const Still = () => (
  <span className="relative h-12 w-20 shrink-0 overflow-hidden rounded-xl bg-(--cam)" aria-hidden>
    <img src={lesson} alt="" className="size-full object-cover" />
    <b className="absolute right-1 bottom-1 rounded-md bg-(--video-chip) px-1.5 text-caption text-(--on-video)">Em</b>
  </span>
);

/** As many as fit two rows. The button counts them all. */
const SHOWN = 8;
/** The lessons in the box as their pictures or, before there are any, what to look for in one. */
export const Pasted = ({ videos }: { videos: readonly string[] }) =>
  videos.length ? (
    <div className="mt-3 flex flex-wrap gap-2">{videos.slice(0, SHOWN).map((v) => <Thumb key={v} video={v} />)}</div>
  ) : (
    <p className="mt-3 flex items-center gap-3 px-1 text-subhead leading-snug text-label2">
      <Still />
      Best with chords on screen
    </p>
  );
