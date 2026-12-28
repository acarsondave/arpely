import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useShortcuts } from '../app/shortcuts';
import type { EarRoom } from '../audio/earRoom';
import { EarNeck, QuestionNeck } from '../drills/earNeck';
import { Replay, Trail, TuneBar, TuneTab, TwoNotes, VoiceDisc, type Mark } from '../drills/earPicture';
import { INTERVALS, type IntervalId, type Song } from '../ear/notes';
import type { Replayed, Stage } from '../ear/stage';
import type { FindNote, LearnSet, TellSet, TuneHunt } from '../ear/stages';
import { ArrowRight, Check, Eye, MusicNote, SkipBack, SkipForward, SpeakerHigh, X } from '../ui/icons';
import { useDesktop } from '../ui/media';
import { KeyHint } from '../ui/Kbd';
import { MenuList, Popover } from '../ui/Popover';
import { Count } from './drill';
import { EarScreen } from './earScreen';
import { findWords, learnWords, tellWords, tuneWords } from './earWords';
import { Act, type LogRow } from './frame';

/* One screen per exercise. They only draw: what happens next is decided in src/ear/stages.ts. */

/** What the session gives every exercise: its top bar, its actions, the sound, and seconds left for the log. */
type ViewProps<T> = { stage: T; room: EarRoom; paused: boolean; trouble: string | null; top: ReactNode; acts: ReactNode; left: number };

const useStage = <S extends Replayed>(stage: Stage<S>): S => useSyncExternalStore(stage.subscribe, stage.get);

/** The note sounding now, so its dot can ripple. */
function useSounding(room: EarRoom): number | null {
  const [midi, setMidi] = useState<number | null>(null);
  useEffect(() => {
    const id = setInterval(() => setMidi(room.sounding()), 60);
    return () => clearInterval(id);
  }, [room]);
  return midi;
}

/** The answers so far, newest first. An exercise keeps only its counts, so each new answer is read off them. */
function useAnswers(s: { right: number; asked: number }, name: string, left: number): LogRow[] {
  const [rows, setRows] = useState<LogRow[]>([]);
  if (s.asked <= rows.length) return rows;
  const next = [{ left, chord: name, ok: s.right > rows.filter((r) => r.ok).length }, ...rows];
  setRows(next);
  return next;
}
const marksOf = (rows: readonly LogRow[], open: boolean): Mark[] => [...rows.map((r) => (r.ok ? ('right' as const) : ('wrong' as const))).reverse(), ...(open && rows.length ? ['now' as const] : [])];

function Score({ right, asked }: { right: number; asked: number }) {
  return (
    <div className="flex items-baseline gap-3" role="img" aria-label={`${right} right of ${asked}`}>
      <Count value={right} />
      <span className="num text-title2 font-semibold text-label2">of {asked}</span>
    </div>
  );
}

const Tools = ({ children }: { children: ReactNode }) => <div data-tools className="flex gap-2.5">{children}</div>;
type ToolProps = { icon: ReactNode; label: ReactNode; hint?: string; keys: string; onClick: () => void; disabled?: boolean; kind?: 'primary'; grow?: number };
/** A phone row of three has no room for icons, so they show on desktop only. */
function Tool({ icon, ...act }: ToolProps) {
  const desk = useDesktop();
  return <Act {...act} icon={desk || act.kind ? icon : undefined} />;
}
const hearIcon = <SpeakerHigh size={22} weight="fill" aria-hidden />;
const skipIcon = <SkipForward size={22} weight="fill" aria-hidden />;
const nextIcon = <ArrowRight size={22} weight="bold" aria-hidden />;

export function FindView({ stage, paused, trouble, top, acts }: ViewProps<FindNote>) {
  const s = useStage(stage);
  const found = s.phase === 'hum' ? 0 : s.n + Number(s.there);
  const off = paused || s.phase !== 'match';
  const again = () => !off && !s.there && stage.again();
  const skip = () => !off && stage.skip();
  useShortcuts({ r: again, n: skip }, { modal: false });
  // The disc already points the way, so the words carry no second arrow.
  const { say, sub } = findWords(s);
  return (
    <EarScreen
      top={top}
      acts={acts}
      words={{ say, sub }}
      picture={<VoiceDisc is={s.there ? 'there' : s.playing ? 'app' : s.hint === 'higher' || s.hint === 'lower' ? s.hint : 'you'} />}
      trail={<Trail marks={Array.from({ length: s.of }, (_, i) => (i < found ? 'right' : i === found ? 'now' : 'ahead'))} label={`${found} of ${s.of} notes`} />}
      ears={s.playing || paused ? 'off' : 'on'}
      trouble={trouble}
      tools={
        <Tools>
          <Tool icon={hearIcon} label="Hear again" keys="R" onClick={again} disabled={off || s.there} />
          <Tool icon={skipIcon} label="Can’t reach it" keys="N" onClick={skip} disabled={off} />
        </Tools>
      }
    />
  );
}

export function LearnView({ stage, room, paused, trouble, top, acts, left }: ViewProps<LearnSet>) {
  const s = useStage(stage);
  const sounding = useSounding(room);
  const it = INTERVALS[s.question.interval];
  const rows = useAnswers(s, it.short, left);
  const verdict = s.phase === 'verdict';
  const appSounds = s.phase === 'song' || s.phase === 'first';
  const judging = s.quiet && (s.phase === 'play-root' || s.phase === 'play-next');
  const run = (off: boolean, go: () => void) => ({ disabled: paused || off, onClick: () => !paused && !off && go() });
  const again = run(false, () => stage.again());
  const on = run(verdict ? s.full : appSounds, () => (verdict ? stage.next() : stage.skip()));
  const had = run(false, () => stage.mark(true));
  const missed = run(false, () => stage.mark(false));
  useShortcuts(judging ? { r: again.onClick, Enter: had.onClick, x: missed.onClick } : { r: again.onClick, n: on.onClick }, { modal: false });
  return (
    <EarScreen
      top={top}
      acts={acts}
      words={learnWords(s)}
      picture={<QuestionNeck question={s.question} next={verdict ? 'found' : s.shape ? 'shown' : 'hidden'} sounding={sounding} />}
      ears={s.quiet ? 'self' : appSounds || verdict || paused ? 'off' : 'on'}
      trouble={trouble}
      score={<Score right={s.right} asked={s.asked} />}
      log={rows}
      trail={<Trail marks={marksOf(rows, !verdict)} label={`${s.right} of ${s.asked} right`} />}
      tools={
        judging ? (
          <Tools>
            {/* The narrowest phone has room for one word beside the two answers. */}
            <Tool icon={hearIcon} label={<span>Hear<span className="max-narrow:hidden"> again</span></span>} hint="Hear again" keys="R" {...again} />
            <Tool icon={<X size={22} weight="bold" aria-hidden />} label="I was off" keys="X" {...missed} />
            <Tool icon={<Check size={22} weight="bold" aria-hidden />} label="I had it" keys="Enter" {...had} />
          </Tools>
        ) : (
          <Tools>
            <Tool icon={hearIcon} label="Hear again" keys="R" grow={1.3} {...again} />
            <SongTool stage={stage} songs={it.songs} now={s.song.id} off={paused || verdict} />
            <Tool icon={verdict ? nextIcon : skipIcon} label={verdict ? 'Next' : s.quiet ? 'I sang it' : 'Skip'} keys="N" {...on} />
          </Tools>
        )
      }
    />
  );
}

/** The songs that start with this interval; picking one plays it from the first note. */
function SongTool({ stage, songs, now, off }: { stage: LearnSet; songs: readonly Song[]; now: string; off: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<HTMLElement | null>(null);
  const open = () => !off && setAt(box.current);
  useShortcuts({ g: open }, { modal: false });
  return (
    <div ref={box} className="flex min-w-0 flex-1">
      <Tool icon={<MusicNote size={22} weight="bold" aria-hidden />} label="Song" keys="G" onClick={open} disabled={off} />
      <Popover anchor={at} onClose={() => setAt(null)} label="Song to sing it by" role="menu" width={280}>
        <MenuList onClose={() => setAt(null)} groups={[songs.map(({ id, name }) => ({ label: name, icon: id === now ? <Check size={20} weight="bold" /> : <MusicNote size={20} />, checked: id === now, run: () => stage.useSong(id) }))]} />
      </Popover>
    </div>
  );
}

type TellProps = ViewProps<TellSet> & { /** The song each interval is sung by, for its button. */ songs: Partial<Record<IntervalId, string>> };
export function TellView({ stage, room, songs, paused, trouble, top, acts, left }: TellProps) {
  const s = useStage(stage);
  const desk = useDesktop();
  const midi = useSounding(room);
  const it = INTERVALS[s.question.interval];
  const rows = useAnswers(s, it.short, left);
  const answered = s.verdict !== null;
  const chosen = s.answer ?? s.gut;
  const pick = (id: IntervalId) => !paused && stage.pick(id);
  const nextOff = paused || s.full || !(s.test ? s.answer : answered);
  const next = () => !nextOff && stage.next();
  const again = () => !paused && stage.again();
  useShortcuts({ ...Object.fromEntries(s.known.map((id, i) => [`${i + 1}`, () => pick(id)])), n: next, ...(!s.test && { r: again }) }, { modal: false });
  const look = (id: IntervalId) => {
    if (s.verdict && id === s.question.interval) return 'fx-pop bg-ok text-canvas';
    if (s.verdict === false && id === s.question.interval) return 'text-tint-text shadow-[inset_0_0_0_2.5px_var(--tint)]';
    if (s.verdict === false && id === s.answer) return 'bg-cell2 text-label3 line-through decoration-bad decoration-2';
    if (!answered && id === chosen) return 'bg-tint/15 text-tint-text shadow-[inset_0_0_0_2px_var(--tint)]';
    return `press ${desk ? 'desk-hover-lift bg-canvas' : 'bg-cell'} text-label shadow-[inset_0_0_0_1px_var(--sep)]`;
  };
  // The test keeps its marks to itself until the end.
  const marks: Mark[] = s.test ? Array.from({ length: s.of }, (_, i) => (i < s.asked ? 'given' : i === s.asked ? 'now' : 'ahead')) : marksOf(rows, !answered);
  return (
    <EarScreen
      top={top}
      acts={acts}
      words={tellWords(s, stage.part.level === 0)}
      picture={<TwoNotes semis={it.semitones} sounding={midi === s.question.rootMidi ? 1 : midi === s.question.nextMidi ? 2 : null} shown={answered} plays={s.test ? s.plays : undefined} replay={!s.test && <Replay on={s.playing || s.replaying} off={paused} onClick={again} />} />}
      choices={
        <div className="grid auto-cols-fr grid-flow-col gap-2 lg:gap-3" role="group" aria-label="Interval">
          {s.known.map((id) => {
            const song = INTERVALS[id].songs.find((x) => x.id === songs[id])?.name;
            return (
              <button key={id} type="button" aria-label={INTERVALS[id].name} aria-pressed={chosen === id} aria-disabled={paused || answered || undefined} onClick={() => pick(id)} className={`flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-2 flat-phone:py-1 lg:min-h-24 short-desk:min-h-16 ${look(id)}`}>
                <span className="text-title3 leading-tight font-bold first-letter:uppercase lg:text-title1">{INTERVALS[id].short}</span>
                {!s.test && song && <span className="text-center text-caption leading-tight text-balance opacity-80 lg:text-callout">{song}</span>}
              </button>
            );
          })}
        </div>
      }
      ears="none"
      trouble={trouble}
      score={s.test ? <Score right={s.asked} asked={s.of} /> : <Score right={s.right} asked={s.asked} />}
      log={s.test ? undefined : rows}
      trail={<Trail marks={marks} label={s.test ? `${s.asked} of ${s.of} answered` : `${s.right} of ${s.asked} right`} />}
      tools={
        <Tools>
          <Tool icon={nextIcon} label="Next question" keys="N" onClick={next} disabled={nextOff} />
        </Tools>
      }
    />
  );
}

/** Back to the tune's first note, which is the only thing that gives up the place in it. */
const StartOver = ({ off, onClick }: { off: boolean; onClick: () => void }) => (
  <KeyHint label="Start over" keys={['O']}>
    <button type="button" aria-label="Start over" aria-disabled={off || undefined} onClick={onClick} className="press -my-3 grid size-11 shrink-0 place-items-center rounded-full bg-cell2 text-label aria-disabled:opacity-40">
      {/* Not the arrow of Again, which starts the whole exercise over. */}
      <SkipBack size={20} weight="fill" aria-hidden />
    </button>
  </KeyHint>
);

export function TuneView({ stage, room, paused, trouble, top, acts, onNext }: ViewProps<TuneHunt> & { onNext: () => void }) {
  const s = useStage(stage);
  const desk = useDesktop();
  const sounding = useSounding(room);
  const from = s.place === 0 ? s.start.fret : s.start.fret - 3;
  const first = () => !paused && stage.again();
  const over = () => !paused && s.at > 0 && stage.restart();
  const hear = () => !paused && stage.hearTune();
  const peek = () => !paused && stage.peek();
  const mark = () => !paused && stage.mark();
  useShortcuts(s.done ? { n: onNext, h: hear } : { r: first, h: hear, m: peek, o: over, ...(s.quiet && { n: mark }) }, { modal: false });
  const hearTool = <Tool icon={<MusicNote size={22} weight="bold" aria-hidden />} label="Whole tune" keys="H" grow={1.2} onClick={hear} disabled={paused} />;
  return (
    <EarScreen
      top={top}
      acts={acts}
      words={tuneWords(s)}
      picture={s.tab ? <TuneTab tune={s.tune} tab={s.tab} at={s.quiet ? null : s.at} /> : <EarNeck dots={[{ at: s.start, tone: 'root', rings: sounding !== null }]} from={from - 1} />}
      ears={s.quiet ? 'none' : s.done || s.playing || paused ? 'off' : 'on'}
      trouble={trouble}
      score={!s.quiet && <Score right={s.at} asked={s.tune.notes.length} />}
      trail={s.quiet ? undefined : <TuneBar at={s.at} of={s.tune.notes.length} bare={desk} over={!s.done && s.at > 0 && <StartOver off={paused} onClick={over} />} />}
      tools={
        s.done ? (
          <Tools>
            {hearTool}
            <Tool icon={nextIcon} label="Next" keys="N" onClick={onNext} />
          </Tools>
        ) : (
          <Tools>
            {/* A row holds three. The whole tune opens on its first note, so without the mic that one waits for the tab to be out of the way. */}
            {(!s.quiet || s.tab) && <Tool icon={hearIcon} label="First note" keys="R" onClick={first} disabled={paused} />}
            {hearTool}
            {!s.tab && <Tool icon={<Eye size={22} weight="bold" aria-hidden />} label="Tab" hint="Show tab" keys="M" onClick={peek} disabled={paused} />}
            {s.quiet && <Tool icon={<Check size={22} weight="bold" aria-hidden />} label="Found it" keys="N" onClick={mark} disabled={paused} />}
          </Tools>
        )
      }
    />
  );
}
