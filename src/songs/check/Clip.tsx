import { useEffect, useState } from 'react';
import { Button } from '../../ui/Button';
import { ArrowSquareOut, Pause, Play } from '../../ui/icons';
import { useOnline } from '../../ui/media';
import { MediaSlot } from '../parts';
import { useVideo } from '../player';
import type { Span } from './edits';

type ClipProps = { lesson: string; /** Null when the reading never said where this is. */ span: Span | null };

/** The lesson, cued to the bit in question and looping it, so an ear can settle what the reading couldn't. */
export function Clip(props: ClipProps) {
  const [tries, setTries] = useState(0);
  return <Player key={`${props.lesson}-${tries}`} {...props} onRetry={() => setTries(tries + 1)} />;
}

const SLOW = 0.5;
const LOOP_CHECK_MS = 200;

function Player({ lesson, span, onRetry }: ClipProps & { onRetry: () => void }) {
  const { video, status } = useVideo();
  const online = useOnline();
  const [slow, setSlow] = useState(false);
  // Kept here, since taking the failed player off the screen puts its status back to loading.
  const [failed, setFailed] = useState<'gone' | 'other' | null>(null);
  const from = span?.from;
  const to = span?.to;
  useEffect(() => {
    const stop = video.subscribe(() => {
      if (video.status.phase === 'failed') setFailed(video.status.failure === 'gone' ? 'gone' : 'other');
    });
    return () => void stop();
  }, [video]);
  useEffect(() => {
    if (status.phase === 'ready' && from !== undefined) video.seek(from);
  }, [video, status.phase, from]);
  useEffect(() => {
    if (!status.playing || from === undefined || to === undefined) return;
    const timer = setInterval(() => (video.time() > to || video.time() < from - 1) && video.seek(from), LOOP_CHECK_MS);
    return () => clearInterval(timer);
  }, [video, status.playing, from, to]);
  // A lesson that can't play gives its room to the question instead of holding a grey box open.
  if (failed || !online) {
    return (
      <div role="status" className="flex min-h-12 flex-wrap items-center gap-x-2 rounded-card bg-cell py-1.5 pr-1.5 pl-4 card-edge">
        <p className="min-w-40 flex-1 py-1.5 text-subhead leading-snug">
          {!online ? 'The lesson needs internet. Everything else works without it.' : failed === 'gone' ? 'This lesson is no longer on YouTube. Your song still works.' : 'The lesson won’t play here right now.'}
        </p>
        {online && failed === 'other' && (
          <span className="flex">
            <a className="press hover-fill flex h-11 items-center gap-1.5 rounded-full px-3 text-subhead font-semibold whitespace-nowrap text-tint-text" target="_blank" rel="noreferrer" href={`https://www.youtube.com/watch?v=${encodeURIComponent(lesson)}&t=${Math.floor(from ?? 0)}s`}>
              Hear it on YouTube
              <ArrowSquareOut size={16} aria-hidden />
            </a>
            <Button size="desk" kind="plain" onClick={onRetry}>Try again</Button>
          </span>
        )}
      </div>
    );
  }
  const ready = status.phase === 'ready';
  return (
    <div>
      <MediaSlot id={lesson} empty="" s={{ video, status, online, waits: false }} />
      <div className="mt-2 flex items-center gap-2">
        <Button size="desk" kind="tonal" disabled={!ready} onClick={() => (status.playing ? video.pause() : video.play())}>
          {status.playing ? <Pause size={16} weight="fill" aria-hidden /> : <Play size={16} weight="fill" aria-hidden />}
          {status.playing ? 'Pause' : from === undefined ? 'Play the lesson' : 'Hear this bit'}
        </Button>
        <Button size="desk" kind={slow ? 'tonal' : 'line'} disabled={!ready} aria-pressed={slow} onClick={() => { video.setRate(slow ? 1 : SLOW); setSlow(!slow); }}>
          Half speed
        </Button>
      </div>
    </div>
  );
}
