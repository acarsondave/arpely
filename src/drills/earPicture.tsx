import { useEffect, type ReactNode } from 'react';
import { barLines, INTERVALS, PLAYS, type IntervalId, type Spot, type Tune } from '../ear/notes';
import type { Live, Note } from '../riffs/model';
import { TabStaff, useWidth } from '../riffs/tab';
import { useReducedMotion } from '../ui/media';
import { ArrowDown, ArrowUp, Check, Microphone, MicrophoneSlash, SpeakerHigh } from '../ui/icons';

/* Ear training's pictures away from the neck: two notes by height, a voice against a note, the answers so far, a tune's tab. */

/** Until it is answered the second note sits here, whatever it is, with no lines to count. */
const NEUTRAL = 7;

/** Two notes as dots; the sounding one ripples. The answer brings the lines, a semitone each, and slides the second note to its height. */
export function TwoNotes({ semis, sounding, shown, plays, replay }: { semis: number; sounding: 1 | 2 | null; shown: boolean; /** How often it has sounded, of the times the test allows. */ plays?: number; replay?: ReactNode }) {
  // Half a dot and its ring stay on the card past the outer lines.
  const up = (n: number) => `calc((var(--h) - 2 * var(--pad)) * ${n / 12})`;
  const dot = (n: 1 | 2) => {
    const on = sounding === n;
    const at = n === 1 ? 0 : NEUTRAL;
    return (
      <span className="ear-dot absolute" style={{ left: n === 1 ? '30%' : '70%', bottom: `calc(var(--pad) + ${up(at)})`, transform: `translate(-50%, calc(50% - ${up((n === 2 && shown ? semis : at) - at)}))` }}>
        {on && <span className="b1-ripple absolute inset-0 rounded-full bg-tint/50" aria-hidden />}
        <span className={`relative grid size-12 place-items-center rounded-full tiny-phone:size-9 flat-phone:size-9 lg:size-16 ${on ? 'bg-tint text-on-tint' : shown && n === 2 ? 'bg-ok text-canvas' : 'bg-cell2 text-label2'}`}>
          {/* First and second: a speaker here would look like something to press. */}
          <span className="num text-title3 font-bold lg:text-title1">{n}</span>
        </span>
      </span>
    );
  };
  return (
    <div className="flex h-(--h) w-full items-center rounded-panel bg-cell card-edge [--h:--spacing(44)] [--pad:--spacing(8.25)] tiny-phone:[--h:--spacing(30)] tiny-phone:[--pad:--spacing(6)] flat-phone:[--h:--spacing(33)] flat-phone:[--pad:--spacing(6)] lg:[--h:--spacing(65)] lg:[--pad:--spacing(11)] short-desk:[--h:--spacing(33)] short-desk:[--pad:--spacing(9)]">
      <div className="relative h-full flex-1" role="img" aria-label={shown ? `The second note is ${semis} frets higher` : 'First note, then the second'}>
        {Array.from({ length: 13 }, (_, i) => (
          <span key={i} className={`absolute inset-x-4 h-px bg-sep transition-opacity duration-(--dur-base) ease-out ${shown ? '' : 'opacity-0'}`} style={{ bottom: `calc(var(--pad) + ${up(i)})` }} aria-hidden />
        ))}
        {dot(1)}
        {dot(2)}
        {plays !== undefined && (
          <span className="absolute top-3 right-3.5 flex gap-1.5" role="img" aria-label={`Played ${plays} of ${PLAYS} times`}>
            {Array.from({ length: PLAYS }, (_, i) => (
              <span key={i} className={`size-2 rounded-full ${i < plays ? 'bg-label2' : 'bg-cell2 shadow-[inset_0_0_0_1.5px_var(--label3-graphic)]'}`} />
            ))}
          </span>
        )}
      </div>
      {replay}
    </div>
  );
}

/** Plays the question again, as often as somebody likes: the biggest thing to press while it is open. */
export function Replay({ on, off, onClick }: { on: boolean; off: boolean; onClick: () => void }) {
  return (
    <button type="button" data-ear-replay aria-disabled={off || undefined} onClick={onClick} className="press mr-3 flex shrink-0 flex-col items-center gap-1.5 text-footnote font-semibold aria-disabled:opacity-40 lg:mr-10 lg:gap-3 lg:text-title3">
      <span className="relative grid size-20 place-items-center rounded-full bg-tint text-on-tint tiny-phone:size-16 flat-phone:size-16 lg:size-28 short-desk:size-20">
        {on && <span className="b1-ripple absolute inset-0 rounded-full bg-tint/40" aria-hidden />}
        <SpeakerHigh size={32} weight="fill" className="relative" aria-hidden />
      </span>
      Hear again
    </button>
  );
}

/** The voice against the note asked for: which way to go, or that it is there. */
export function VoiceDisc({ is }: { is: 'app' | 'you' | 'off' | 'higher' | 'lower' | 'there' }) {
  const Icon = { app: SpeakerHigh, you: Microphone, off: MicrophoneSlash, higher: ArrowUp, lower: ArrowDown, there: Check }[is];
  const look = is === 'there' ? 'bg-ok text-canvas' : is === 'app' ? 'bg-tint text-on-tint' : is === 'you' ? 'bg-cell text-label card-edge' : is === 'off' ? 'bg-cell text-label2 card-edge' : 'bg-[color-mix(in_oklab,var(--tint)_12%,var(--cell))] text-tint-text shadow-[inset_0_0_0_2px_var(--tint)]';
  return (
    <div className="grid place-items-center py-3 flat-phone:py-0" aria-hidden>
      <span className="relative grid size-36 place-items-center tiny-phone:size-28 flat-phone:size-28 lg:size-52">
        {is === 'app' && <span className="b1-ripple absolute inset-0 rounded-full bg-tint/40" />}
        <span key={is} className={`relative grid size-full place-items-center rounded-full [&>svg]:size-1/2 ${is === 'there' ? 'fx-pop' : ''} ${look}`}>
          <Icon size={64} weight="bold" />
        </span>
      </span>
    </div>
  );
}

export type Mark = 'right' | 'wrong' | 'given' | 'now' | 'ahead';
const DOT: Record<Mark, string> = {
  right: 'bg-ok',
  wrong: 'shadow-[inset_0_0_0_2.5px_var(--bad)]',
  given: 'bg-label2',
  now: 'shadow-[inset_0_0_0_2.5px_var(--tint)]',
  ahead: 'bg-cell2 shadow-[inset_0_0_0_1.5px_var(--label3-graphic)]',
};
/** The questions so far, a dot each: solid for right, hollow for wrong. */
export function Trail({ marks, label }: { marks: readonly Mark[]; label: string }) {
  return (
    <span className="flex min-h-3 flex-wrap items-center justify-center gap-1.5 max-w-44 flat-phone:max-w-none flat-phone:gap-1" role="img" aria-label={label}>
      {marks.map((m, i) => (
        <span key={i} className={`size-3 rounded-full flat-phone:size-2 ${DOT[m]}`} />
      ))}
    </span>
  );
}

/** How far into a tune the player is; `bare` where the count stands beside it. */
export function TuneBar({ at, of, bare, over }: { at: number; of: number; bare?: boolean; /** Starts it over. */ over?: ReactNode }) {
  const bar = (
    <div className="flex w-full items-center gap-3" role="img" aria-label={`${at} of ${of} notes`}>
      <span className="h-2 flex-1 overflow-hidden rounded-full bg-cell2">
        <span className="block h-full origin-left rounded-full bg-ok transition-transform duration-(--dur-base) ease-out" style={{ transform: `scaleX(${at / of})` }} />
      </span>
      {!bare && (
        <span className="num text-footnote font-semibold text-label2" aria-hidden>
          {at} of {of}
        </span>
      )}
    </div>
  );
  return (
    <div className="flex w-full items-center gap-3">
      {bar}
      {over}
    </div>
  );
}

const GAP = 16;
/** Slots narrower than this run neighbouring frets together. */
const SLOT_MIN = 16;

/** A tune as slots: one a beat, or two where it has shorter notes. A short pair is drawn even: the tab says where, the ear says when. */
function tuneSlots(tune: Tune, tab: readonly Spot[]): { notes: Note[]; bar: number; bars: number } {
  const perBeat = tune.beats.every(Number.isInteger) ? 1 : 2;
  const [beats, pickup] = tune.bar;
  let beat = pickup ? beats - pickup : 0;
  const notes = tab.map((spot, i) => {
    const t = Math.floor(beat * perBeat);
    beat += tune.beats[i] ?? 1;
    return { s: spot.string - 1, f: spot.fret, t };
  });
  return { notes, bar: beats * perBeat, bars: barLines(tune).filter(Boolean).length + 1 };
}

/** A tune's tab in lines of whole bars, with the line being played in view. A line is 28 high, and only whole ones show. `at`: the notes found so far, or null when nothing listens. */
export function TuneTab({ tune, tab, at }: { tune: Tune; tab: readonly Spot[]; at: number | null }) {
  const [room, width] = useWidth<HTMLDivElement>();
  const { notes, bar, bars } = tuneSlots(tune, tab);
  const per = [4, 3, 2].find((n) => (width - 22) / (n * bar) >= SLOT_MIN) ?? 1;
  const lines = Array.from({ length: Math.ceil(bars / per) }, (_, l) => ({ from: l * per * bar, slots: per * bar }));
  const now = notes[Math.min(at ?? 0, notes.length - 1)]?.t ?? 0;
  const line = Math.floor(now / (per * bar));
  const reduced = useReducedMotion();
  useEffect(() => {
    const row = room.current?.children[line];
    if (row instanceof HTMLElement) room.current?.scrollTo({ top: row.offsetTop, behavior: reduced ? 'auto' : 'smooth' });
  }, [line, per, reduced, room]);
  return (
    <div ref={room} role="region" tabIndex={0} aria-label={`Tab of ${tune.name}`} className="thin-scroll relative max-h-56 w-full overflow-y-auto overscroll-contain rounded-panel bg-cell px-2 card-edge tiny-phone:max-h-28 flat-phone:max-h-28 lg:max-h-112 short-desk:max-h-56">
      {width > 0 &&
        lines.map(({ from, slots }) => {
          const first = notes.findIndex((n) => n.t >= from);
          const here = notes.filter((n) => n.t >= from && n.t < from + slots).map((n) => ({ ...n, t: n.t - from }));
          const live: Live = Object.fromEntries(here.flatMap((_, i) => (at === null || first + i > at ? [] : [[i, { st: first + i < at ? 'heard' : 'now' }]])));
          return (
            <div key={from} className="pb-1.5">
              <TabStaff notes={here} slots={slots} bar={bar} size="sm" gapPx={GAP} barNums={false} live={live} label={here.map((n) => `string ${n.s + 1} fret ${n.f}`).join(', ')} />
            </div>
          );
        })}
    </div>
  );
}

/** Five letter names counted from C, which is what makes G its fifth. */
export function CountNames() {
  return (
    <ol className="flex w-full justify-center gap-2" aria-label="C is 1, D is 2, E is 3, F is 4, G is 5">
      {['C', 'D', 'E', 'F', 'G'].map((name, i) => (
        <li key={name} className="flex flex-1 flex-col items-center gap-2 lg:max-w-28">
          <span className={`grid aspect-square w-full max-w-16 place-items-center rounded-full text-title2 font-bold lg:max-w-24 lg:text-large ${i === 0 ? 'bg-tint text-on-tint' : i === 4 ? 'bg-ok text-canvas' : 'bg-cell card-edge'}`}>{name}</span>
          <span className="num text-callout font-semibold text-label2">{i + 1}</span>
        </li>
      ))}
    </ol>
  );
}

/** The intervals as bars of their true height, for a preview: solid for the one in hand, plain for those met. */
export function IntervalBars({ of }: { of: readonly { id: IntervalId; state: 'now' | 'met' | 'ahead' }[] }) {
  return (
    <div className="grid w-full auto-cols-fr grid-flow-col gap-2" role="img" aria-label={of.filter((x) => x.state === 'now').map((x) => INTERVALS[x.id].name).join(', ')}>
      {of.map(({ id, state }) => (
        <div key={id} className="flex flex-col items-center gap-3">
          <div className="relative h-32 w-6 short-desk:h-24">
            <span className="absolute bottom-3 left-1/2 w-0.5 -translate-x-1/2 bg-label3-graphic" style={{ height: `calc((100% - 24px) * ${INTERVALS[id].semitones / 12})` }} />
            <span className={`absolute bottom-0 left-0 size-6 rounded-full border-2 bg-cell ${state === 'now' ? 'border-tint' : 'border-label3-graphic'}`} />
            <span className={`absolute left-0 size-6 rounded-full ${state === 'now' ? 'bg-tint' : state === 'met' ? 'bg-label2' : 'border-2 border-dashed border-label3-graphic bg-cell'}`} style={{ bottom: `calc((100% - 24px) * ${INTERVALS[id].semitones / 12})` }} />
          </div>
          <span className={`text-footnote ${state === 'now' ? 'font-semibold' : 'text-label2'}`}>{INTERVALS[id].short}</span>
        </div>
      ))}
    </div>
  );
}
