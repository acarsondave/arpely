import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowCounterClockwise, Check, Minus, Play, Plus, X, YoutubeLogo } from '../ui/icons';
import { Button } from '../ui/Button';
import { InfoTip } from '../ui/InfoTip';
import { KeyHint } from '../ui/Kbd';
import { Seg } from '../ui/Seg';
import { useDesktop, useOnline } from '../ui/media';
import { Link, navigate } from '../app/router';
import { useShortcuts } from '../app/shortcuts';
import { countIn } from '../audio/countIn';
import type { SongTiming } from '../store/db';
import type { Song } from '../plan/songs';
import { MediaSlot, Pips } from './parts';
import { useVideo, type Video } from './player';
import { songPath } from './search';
import { blankTiming, cursorOf, nudge, retake, saveTiming, slotsOf, startOver, tap, timeAt, timedCount, timingFor, useTimings, youtubeIdOf } from './timings';

/*
 * The timing editor:
 * play the record and tap each section's first downbeat; a tapped one can be nudged a tenth of a
 * second, retaken, or played with a bar of count-in clicks landing on it. Every change is saved.
 */

const BEATS = [
  { value: '3', label: '3' },
  { value: '4', label: '4' },
  { value: '6', label: '6' },
] as const;

/** m:ss.s, the precision a nudge moves by. */
const stamp = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

/** The video's clock in the corner of the slot, read each frame (the player has no time event). */
function Clock({ video, desk }: { video: Video; desk: boolean }) {
  const el = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      if (el.current) el.current.textContent = stamp(video.time());
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [video]);
  return <span ref={el} aria-hidden className={`num pointer-events-none absolute rounded-md bg-black/60 px-2 py-0.5 font-semibold text-white ${desk ? 'right-3 bottom-3 text-subhead' : 'right-2.5 bottom-2.5 text-footnote'}`} />;
}

function NeedsLink({ onLink, desk }: { onLink: (id: string) => void; desk: boolean }) {
  const [bad, setBad] = useState(false);
  return (
    <div className={`flex aspect-video w-full flex-col items-center justify-center gap-3 bg-cell px-5 shadow-[inset_0_0_0_1.5px_var(--sep)] ${desk ? 'rounded-panel' : 'rounded-card'}`}>
      <YoutubeLogo size={desk ? 36 : 34} weight="fill" className="text-label3" aria-hidden />
      <input
        aria-label="YouTube link"
        aria-invalid={bad}
        aria-describedby={bad ? 'timing-link-error' : undefined}
        type="url"
        placeholder="Paste a YouTube link"
        onChange={(e) => {
          const id = youtubeIdOf(e.target.value);
          setBad(!id && e.target.value.trim() !== '');
          if (id) onLink(id);
        }}
        className="h-12 w-full max-w-110 rounded-xl bg-cell2 px-3.5 text-body text-label focus-visible:outline-hidden! placeholder:text-label3 focus:ring-2 focus:ring-tint"
      />
      {bad && (
        <p id="timing-link-error" role="alert" className="text-footnote font-semibold text-bad">
          Not a YouTube link
        </p>
      )}
    </div>
  );
}

type Saved = { status: 'loading' | 'ready' | 'failed' };

export function TimingScreen({ song }: { song: Song }) {
  const timings = useTimings();
  if (timings.status !== 'ready') return <Frame song={song} saved={timings} />;
  // Taps belong to one upload and one shape of chart: when either has changed, timing starts over.
  const start = timingFor(timings.byId, song) ?? (song.youtubeId ? blankTiming(song, song.youtubeId) : null);
  return <Editor song={song} start={start} />;
}

/** Header and empty body while the saved taps load, or the inline failure when they can't be read. */
function Frame({ song, saved }: { song: Song; saved: Saved }) {
  return (
    <Shell song={song} sub right={null} footer={null}>
      {saved.status === 'failed' && (
        <p role="alert" className="rounded-card bg-bad-bg px-4 py-3 text-subhead font-semibold text-bad">
          Saved timings couldn’t be read
        </p>
      )}
    </Shell>
  );
}

function Shell({ song, sub, right, footer, children }: { song: Song; sub?: boolean; right: ReactNode; footer: ReactNode; children: ReactNode }) {
  const desk = useDesktop();
  const back = (
    <Link to={songPath(song.id)} aria-label={`Close, back to ${song.title}`} className="press grid size-11 shrink-0 place-items-center">
      <span className={`grid size-9 place-items-center rounded-full bg-cell2 text-label2 ${desk ? 'hover-fill' : ''}`}>
        <X size={18} weight="bold" aria-hidden />
      </span>
    </Link>
  );
  return (
    <div className="flex h-full flex-col overflow-hidden bg-canvas pt-[env(safe-area-inset-top)] text-label">
      <header className={`flex shrink-0 items-center gap-2 ${desk ? 'h-16 px-6' : 'h-14 px-2'}`}>
        {desk ? (
          <KeyHint label="Back" keys={['Esc']} side="bottom">
            {back}
          </KeyHint>
        ) : (
          back
        )}
        <div className="min-w-0 flex-1 leading-tight">
          <h1 className={`truncate font-bold tracking-tight ${desk ? 'text-title2' : 'text-title3'}`}>Timing</h1>
          {sub && <div className="truncate text-footnote text-label2">{song.title}</div>}
        </div>
        <div className="flex shrink-0 items-center gap-3 pr-2">{right}</div>
      </header>
      {children}
      {footer}
    </div>
  );
}

function Editor({ song, start }: { song: Song; start: SongTiming | null }) {
  const desk = useDesktop();
  const online = useOnline();
  const { video, status } = useVideo();
  const [t, setT] = useState(start);
  const [sel, setSel] = useState(-1);
  const [note, setNote] = useState<string | null>(null);
  const stopClicks = useRef<(() => void) | null>(null);
  useEffect(() => () => stopClicks.current?.(), []);

  const slots = slotsOf(song);
  const cursor = t ? cursorOf(t) : -1;
  const timed = t ? timedCount(t) : 0;
  const ready = status.phase === 'ready';
  const beatSec = 60 / song.bpm;

  const change = (next: SongTiming) => {
    setT(next);
    setNote(null);
    saveTiming(next).catch(() => setNote('Couldn’t save. Your last change isn’t kept.'));
  };

  const capture = () => {
    if (!t || cursor < 0) return;
    const next = tap(t, cursor, video.time());
    if (next) change(next);
    else setNote(`That’s before ${slots[cursor - 1] ?? 'the last section'}. Play on past it.`);
  };

  /** Plays from a bar before slot i, with count-in clicks landing on its downbeat. */
  const check = (i: number) => {
    const at = t && timeAt(t, i);
    if (at === null || !t) return;
    const lead = t.beatsPerBar * beatSec;
    const from = Math.max(0, at - lead);
    video.setRate(1);
    video.seek(from);
    video.play();
    stopClicks.current?.();
    countIn(t.beatsPerBar, beatSec, at - from).then(
      (stop) => (stopClicks.current = stop),
      () => setNote('Clicks can’t play. The video still runs.'),
    );
  };

  const redo = (i: number) => {
    if (!t) return;
    const prev = t.at.slice(0, i).findLast((x) => x !== null);
    change(retake(t, i));
    setSel(-1);
    video.seek(Math.max(0, (prev ?? 0) - beatSec));
  };

  const resume = () => {
    setSel(-1);
    video.play();
  };

  const tapping = ready && status.playing && cursor >= 0 && sel < 0;
  useShortcuts({
    Space: () => (tapping ? capture() : cursor >= 0 && ready ? resume() : undefined),
    '[': () => t && sel >= 0 && change(nudge(t, sel, -0.1)),
    ']': () => t && sel >= 0 && change(nudge(t, sel, 0.1)),
    Escape: () => navigate(songPath(song.id)),
  });

  const now = tapping ? cursor : null;
  const label = slots[cursor] ?? '';
  const footer = !t ? null : tapping ? (
    <KeyHint label="Tap on beat 1" keys={desk ? ['Space'] : undefined} className="w-full">
      <button type="button" onPointerDown={capture} onClick={(e) => e.detail === 0 && capture()} aria-label={`Capture the downbeat of ${label}`} className="press flex h-22 w-full flex-col items-center justify-center rounded-panel bg-tint text-on-tint shadow-lg shadow-tint/30 hover-bright">
        <span className="text-title2 leading-tight font-bold">{label}</span>
        <span className="flex items-center gap-2 text-subhead font-semibold">Tap on beat 1</span>
      </button>
    </KeyHint>
  ) : cursor < 0 ? (
    desk ? null : (
      <Button className="h-16 w-full" onClick={() => navigate(songPath(song.id))}>
        <Check size={22} weight="bold" aria-hidden />
        Done
      </Button>
    )
  ) : (
    <Button className="h-16 w-full" disabled={!ready} onClick={resume}>
      <Play size={22} weight="fill" aria-hidden />
      {timed ? 'Resume tapping' : 'Start tapping'}
    </Button>
  );

  const list = (
    <ol className={`flex flex-col gap-1.5 ${t ? '' : 'opacity-45'}`} aria-label="Sections">
      {slots.map((name, i) => {
        const at = t ? timeAt(t, i) : null;
        const done = at !== null;
        const isCur = i === now;
        const isSel = i === sel;
        return (
          <li key={i} className={`rounded-card ${isSel ? 'bg-cell ring-2 ring-tint' : isCur ? 'bg-tint/12' : 'bg-cell'}`}>
            <div className="flex min-h-14 items-center gap-3 px-3">
              <span className={`grid size-8 shrink-0 place-items-center rounded-full ${done ? 'bg-ok/15 text-ok' : isCur ? 'b3-cursor bg-tint text-on-tint' : 'text-label3 shadow-[inset_0_0_0_1.5px_var(--sep)]'}`}>
                {done ? <Check size={16} weight="bold" aria-label="Timed" /> : <span className={`num font-bold ${desk ? 'text-subhead' : 'text-footnote'}`}>{i + 1}</span>}
              </span>
              <button type="button" disabled={!done} aria-expanded={done ? isSel : undefined} onClick={() => setSel(isSel ? -1 : i)} className="flex h-14 min-w-0 flex-1 items-center gap-3 text-left">
                <span className={`flex-1 truncate text-body ${isCur ? 'font-bold' : 'font-medium'}`}>{name}</span>
                <span className={`num text-subhead ${done ? 'text-label' : 'text-label3'}`}>{at !== null ? stamp(at) : '–:––'}</span>
              </button>
              {done && !isSel && (
                <button type="button" aria-label={`Play ${name} to check it`} onClick={() => check(i)} className={`grid size-11 place-items-center rounded-full text-tint-text ${desk ? 'hover-fill' : ''}`}>
                  <Play size={18} weight="fill" aria-hidden />
                </button>
              )}
            </div>
            {isSel && t && (
              <div className="flex flex-wrap items-center gap-2 px-3 pb-3">
                <KeyHint label="Earlier" keys={desk ? ['['] : undefined}>
                  <button type="button" aria-label={`${name} slightly earlier`} onClick={() => change(nudge(t, i, -0.1))} className="press flex h-11 items-center gap-1 rounded-full bg-cell2 px-3.5 text-subhead font-semibold hover-fill">
                    <Minus size={14} weight="bold" aria-hidden />
                    0.1 s
                  </button>
                </KeyHint>
                <KeyHint label="Later" keys={desk ? [']'] : undefined}>
                  <button type="button" aria-label={`${name} slightly later`} onClick={() => change(nudge(t, i, 0.1))} className="press flex h-11 items-center gap-1 rounded-full bg-cell2 px-3.5 text-subhead font-semibold hover-fill">
                    <Plus size={14} weight="bold" aria-hidden />
                    0.1 s
                  </button>
                </KeyHint>
                <span className="flex-1" />
                <button type="button" aria-label={`Retake ${name}`} onClick={() => redo(i)} className="flex h-11 items-center gap-1.5 rounded-full px-3 text-subhead font-semibold text-tint-text hover-fill">
                  <ArrowCounterClockwise size={16} weight="bold" aria-hidden />
                  Retake
                </button>
                <button type="button" aria-label={`Play ${name} to check it`} onClick={() => check(i)} className="press flex h-11 items-center gap-1.5 rounded-full bg-tint/15 px-3.5 text-subhead font-semibold text-tint-text">
                  <Play size={16} weight="fill" aria-hidden />
                  Play
                </button>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );

  const over = t && timed > 0 && (
    <button type="button" onClick={() => (change(startOver(t)), setSel(-1), video.seek(0))} className="mt-2 flex h-11 items-center gap-1.5 rounded-full px-3 text-subhead font-semibold text-tint-text hover-fill">
      <ArrowCounterClockwise size={16} weight="bold" aria-hidden />
      Start over
    </button>
  );

  const slot = t ? (
    <div className="relative">
      <MediaSlot id={t.videoId} empty="No recording linked" s={{ video, status, online, waits: true }} rounded={desk ? 'rounded-panel' : 'rounded-card'} />
      {ready && <Clock video={video} desk={desk} />}
    </div>
  ) : (
    <NeedsLink desk={desk} onLink={(id) => setT(blankTiming(song, id))} />
  );

  const beats = t && (
    <div className="flex items-center gap-3">
      <span className="flex items-center gap-1 text-subhead text-label2">
        Beats in a bar
        <InfoTip text="Sets how many clicks count into each section while you check it." />
      </span>
      <Seg className={`w-44 ${desk ? '' : 'ml-auto'}`} label="Beats in a bar" tone="neutral" options={BEATS} value={String(t.beatsPerBar) as '3' | '4' | '6'} onChange={(v) => change({ ...t, beatsPerBar: Number(v) })} />
      {desk && <span className="flex-1" />}
      {desk && footer && <div className="w-[min(--spacing(90),40%)]">{footer}</div>}
    </div>
  );

  const message = note && (
    <p role="status" className="text-footnote font-semibold text-label2">
      {note}
    </p>
  );

  const right = t && (
    <span className="flex items-center gap-2" role="img" aria-label={`${timed} of ${slots.length} timed`}>
      <Pips of={slots.length} done={(i) => timeAt(t, i) !== null} now={now} />
      <span className="num text-subhead font-semibold text-label2">
        {timed}/{slots.length}
      </span>
      {desk && cursor < 0 && (
        <Button size="sm" className="px-5" onClick={() => navigate(songPath(song.id))}>
          <Check size={18} weight="bold" aria-hidden />
          Done
        </Button>
      )}
    </span>
  );

  if (desk) {
    return (
      <Shell song={song} sub={!t} right={right} footer={null}>
        <div className="grid min-h-0 flex-1" style={{ gridTemplateColumns: 'minmax(0,1fr) clamp(340px, 28vw, 460px)' }}>
          <div className="flex min-h-0 flex-col items-center justify-center gap-4 p-6">
            <div className="flex w-full flex-col gap-4" style={{ maxWidth: 'calc((100dvh - 4.5rem - 3rem - 11.25rem) * 16 / 9)' }}>
              {slot}
              {beats}
              {message}
            </div>
          </div>
          <aside className="thin-scroll min-h-0 overflow-y-auto border-l border-sep p-5" aria-label="Sections to time">
            {list}
            {over}
          </aside>
        </div>
      </Shell>
    );
  }
  return (
    <Shell song={song} sub={!t} right={right} footer={footer && <div className="shrink-0 px-4 pt-2 pb-[max(env(safe-area-inset-bottom),--spacing(4))]">{footer}</div>}>
      <div className="thin-scroll flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 pt-3 pb-4">
        <div className="flex flex-col gap-3">
          {slot}
          {beats}
          {message}
        </div>
        <div>
          {list}
          {over}
        </div>
      </div>
    </Shell>
  );
}
