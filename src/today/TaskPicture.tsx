import type { ReactNode } from 'react';
import { useSavedPatterns } from '../app/strumPatterns';
import { patternOf, type StrumPattern } from '../audio/pattern';
import { asQuizStanding, levelOf, typeOf, type QuizKind } from '../drills/chordQuiz';
import { EAR_START, INTERVALS, type Way } from '../drills/earQuiz';
import { asLadder, noteName, positions, RUNGS, type Rung } from '../drills/finderQuiz';
import { useScalesShown, useSpiderShown } from '../drills/lastSetup';
import { asStanding, LEVELS, type Level } from '../drills/playbackQuiz';
import { Neck, positionDots, ScaleNeck } from '../drills/scaleNeck';
import { SCALE_START, scaleName } from '../drills/scales';
import { SPIDER_START } from '../drills/spider';
import { StrumRow } from '../drills/strumRow';
import { Wheel } from '../drills/Wheel';
import { useMySongs } from '../plan/savedSongs';
import { songByTitle } from '../plan/songs';
import { knownChordsOf, useLibrary } from '../store/library';
import { clock, type Task } from '../store/model';
import { Chord, hasChord, shapeOf } from '../ui/Chord';
import { ArrowRight, ArrowsLeftRight } from '../ui/icons';
import { Ring } from '../ui/Ring';
import { isSpiderWalk, SpiderCue } from '../ui/SpiderCue';

type Picture = 'chords' | 'strum' | 'finder' | 'circle' | 'ear' | 'playback' | 'quiz' | 'scales' | 'spider' | 'song' | 'timer';

const OWN: Partial<Record<Task['drill'], Picture>> = {
  timing: 'strum',
  pattern: 'strum',
  picking: 'strum',
  finder: 'finder',
  circle: 'circle',
  ear: 'ear',
  playback: 'playback',
  chordtype: 'quiz',
  nextchord: 'quiz',
  scales: 'scales',
  spider: 'spider',
};

/** What a task's preview draws. Without anything to draw it is the timer the task runs as. */
export function pictureOf(task: Task): Picture {
  const own = OWN[task.drill];
  if (own) return own;
  if (isSpiderWalk(task)) return 'spider';
  if (task.drill === 'song' && songByTitle(task.title)) return 'song';
  return task.chords?.length ? 'chords' : 'timer';
}

/** The thing to play, in one card. It takes the room left and never less than its drawing needs. */
export function TaskPicture({ task }: { task: Task }) {
  switch (pictureOf(task)) {
    case 'chords':
      return <Chords names={task.chords ?? []} drill={task.drill} />;
    case 'strum':
      return <Strum task={task} />;
    case 'finder':
      return <Finder />;
    case 'circle':
      return (
        <Card>
          <Wheel size={240} label="The twelve notes in a circle" />
        </Card>
      );
    case 'ear':
      return <Intervals />;
    case 'playback':
      return <Phrase />;
    case 'quiz':
      return <Quiz kind={task.drill === 'nextchord' ? 'nextchord' : 'chordtype'} />;
    case 'scales':
      return <Scale />;
    case 'spider':
      return task.drill === 'spider' ? (
        <Spider />
      ) : (
        <Card>
          <SpiderCue big={false} />
        </Card>
      );
    case 'song':
      return <SongChords title={task.title} />;
    case 'timer':
      return (
        <Card>
          <Ring size={168} stroke={10} value={1}>
            <span className="num text-display-s font-bold">{clock(task.seconds)}</span>
          </Ring>
        </Card>
      );
  }
}

/** `tall` lifts the height cap, which would otherwise win over drawings that need more and spill them out. `waiting` holds the room of a drawing whose setup isn't read yet. */
function Card({ children, caption, tall, waiting }: { children: ReactNode; caption?: ReactNode; tall?: boolean; waiting?: boolean }) {
  return (
    <div className={`flex min-h-40 shrink-0 grow flex-col items-center justify-center gap-4 rounded-card bg-cell px-4 py-5 card-edge short-desk:min-h-34 short-desk:gap-2 short-desk:py-2.5 ${tall ? '' : 'max-h-80'} ${waiting ? '*:invisible' : ''}`}>
      {children}
      {caption && <p className="text-center text-callout font-semibold text-balance wrap-anywhere">{caption}</p>}
    </div>
  );
}

function Diagram({ name, width, place }: { name: string; width: string; place?: number }) {
  return (
    <div className="flex flex-col items-center gap-1">
      {shapeOf(name) && (
        <div className={width}>
          <Chord name={name} fit />
        </div>
      )}
      <span className={`text-callout font-bold ${shapeOf(name) ? '' : 'px-2'}`}>
        {place !== undefined && <span className="num mr-1 font-normal text-label2">{place}</span>}
        {name}
      </span>
    </div>
  );
}

/** One chord fills the card; a change shows its two ways; a rotation numbers its order; more share rows of three. */
function Chords({ names, drill }: { names: readonly string[]; drill: Task['drill'] }) {
  const [a, b] = names;
  if (names.length === 1 && a && hasChord(a))
    return (
      <div className="relative max-h-96 min-h-44 shrink-0 grow rounded-card bg-cell card-edge short-desk:min-h-36">
        <div className="absolute inset-4 [--chord-max:100%] short-desk:inset-2">
          <Chord name={a} fit />
        </div>
      </div>
    );
  if (names.length === 2 && a && b)
    return (
      <Card>
        <div className="flex items-center justify-center gap-3">
          <Diagram name={a} width="w-24 short-desk:w-22" />
          {drill === 'changes' && <ArrowsLeftRight size={20} className="shrink-0 text-label2" aria-hidden />}
          <Diagram name={b} width="w-24 short-desk:w-22" />
        </div>
      </Card>
    );
  return (
    <Card tall={names.length > 3}>
      <DiagramRows names={names} numbered={drill === 'rotation'} />
    </Card>
  );
}

function DiagramRows({ names, numbered }: { names: readonly string[]; numbered?: boolean }) {
  return (
    <div className="flex flex-wrap items-end justify-center gap-x-2 gap-y-4 short-desk:gap-y-2">
      {names.map((n, i) => (
        <Diagram key={i} name={n} width="w-20 short-desk:w-18" place={numbered ? i + 1 : undefined} />
      ))}
    </div>
  );
}

/** Strum timing is one down strum on every click (Timing.tsx). */
const ON_THE_BEAT: StrumPattern = { name: 'One bar', strokes: ['down', 'down', 'down', 'down'], counts: ['1', '2', '3', '4'], perClick: 1, group: 4 };
/** Alternate picking is one pick on every click, down then up. */
const ALTERNATE: StrumPattern = { ...ON_THE_BEAT, name: 'Alternate picking', strokes: ['down', 'up', 'down', 'up'] };

function Strum({ task }: { task: Task }) {
  const saved = useSavedPatterns();
  const pattern = task.drill === 'timing' ? ON_THE_BEAT : task.drill === 'picking' ? ALTERNATE : patternOf(task, saved);
  // The title is usually the pattern's own name; any other title runs the first built-in, so that one is named.
  const named = task.drill !== 'pattern' || task.title.toLowerCase().endsWith(pattern.name.toLowerCase());
  return (
    <Card caption={named ? undefined : pattern.name}>
      <div className="w-full">
        <StrumRow pattern={pattern} now={-1} big />
      </div>
    </Card>
  );
}

/** Where the rung asks, unnamed: naming the notes is the drill. */
function Finder() {
  const at = asLadder(useLibrary().finder).at;
  const rung = RUNGS[at] as Rung;
  const asked = positions(rung);
  return (
    <Card caption={rung.label}>
      <div className="w-full">
        <Neck
          snug
          lo={rung.minFret}
          span={Math.max(6, rung.maxFret - rung.minFret + 1)}
          label={`${rung.label}: ${asked.length} places on the neck`}
          dot={(s, f) => asked.some((p) => p.string === s && p.fret === f) && <span className="relative size-3 rounded-full bg-tint" />}
        />
      </div>
    </Card>
  );
}

const WAY: Record<Way, string> = { up: 'going up', down: 'going down', together: 'together' };

/** The intervals asked, each as its two notes at their true distance. */
function Intervals() {
  const asked = INTERVALS.filter((i) => EAR_START.intervals.includes(i.id));
  const ways = EAR_START.ways.map((w) => WAY[w]).join(' or ');
  return (
    <Card caption={`Two notes, ${ways}`}>
      <div className="grid w-full auto-cols-fr grid-flow-col gap-2" role="img" aria-label={asked.map((i) => i.name).join(', ')}>
        {asked.map((i) => (
          <div key={i.id} className="flex flex-col items-center gap-3">
            <div className="relative h-32 w-6 short-desk:h-24">
              <span className="absolute bottom-3 left-1/2 w-0.5 -translate-x-1/2 bg-label3-graphic" style={{ height: `calc((100% - 24px) * ${i.semis / 12})` }} />
              <span className="absolute bottom-0 left-0 size-6 rounded-full border-2 border-tint bg-cell" />
              <span className="absolute left-0 size-6 rounded-full bg-tint" style={{ bottom: `calc((100% - 24px) * ${i.semis / 12})` }} />
            </div>
            <span className="text-footnote text-label2">{i.name}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

/** The phrase to echo at the player's level: a slot a note, the given one filled, over the notes it draws from. */
function Phrase() {
  const level = LEVELS[asStanding(useLibrary().playback).at] as Level;
  return (
    <Card caption={`${level.notes} notes${level.startGiven ? ', the first one named' : ''}`}>
      <div className={`flex justify-center ${level.notes > 4 ? 'gap-1.5' : 'gap-2.5'}`} aria-hidden>
        {Array.from({ length: level.notes }, (_, i) => (
          <span key={i} className={`rounded-full ${level.notes > 4 ? 'size-8' : 'size-14 short-desk:size-12'} ${i === 0 && level.startGiven ? 'bg-tint' : 'border-2 border-dashed border-label3-graphic'}`} />
        ))}
      </div>
      <ul className={`grid gap-1.5 ${level.pcs.length > 7 ? 'grid-cols-6' : 'grid-cols-7'}`} aria-label="Notes it can play">
        {level.pcs.map((pc) => (
          <li key={pc} className="grid h-8 w-7.5 place-items-center rounded-lg bg-cell2 text-subhead font-semibold">
            {noteName(pc)}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** The chords a quiz can play at the player's level, under the answers it takes. */
function Quiz({ kind }: { kind: QuizKind }) {
  const lib = useLibrary();
  const { items, answers } = levelOf(kind, asQuizStanding(lib.quiz, kind).at, knownChordsOf(lib));
  if (kind === 'nextchord')
    return (
      <Card>
        <div className="flex items-center justify-center gap-3">
          <Diagram name="C" width={items.length > 2 ? 'w-17' : 'w-24 short-desk:w-22'} />
          <ArrowRight size={20} className="shrink-0 text-label2" aria-hidden />
          <div className={`grid gap-x-3 gap-y-3 ${items.length > 2 ? 'grid-cols-2' : ''}`}>
            {items.map((c) => (
              <Diagram key={c} name={c} width={items.length > 2 ? 'w-14' : 'w-22 short-desk:w-18'} />
            ))}
          </div>
        </div>
      </Card>
    );
  return (
    <Card>
      <dl className="flex w-full flex-col gap-4 short-desk:gap-3">
        {answers.map((a) => (
          <div key={a} className="text-center">
            <dt className="text-callout font-semibold">{a}</dt>
            <dd className="mt-1.5 flex flex-wrap justify-center gap-1.5">
              {items
                .filter((c) => typeOf(c) === a)
                .map((c) => (
                  <span key={c} className="grid h-9 min-w-10 place-items-center rounded-lg bg-cell2 px-2 text-callout font-bold">
                    {c}
                  </span>
                ))}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function Scale() {
  const read = useScalesShown();
  const cfg = read ?? SCALE_START;
  return (
    <Card waiting={!read} caption={`${scaleName(cfg)}, position ${cfg.position}`}>
      <div className="w-full">
        <ScaleNeck snug cfg={cfg} dots={positionDots(cfg)} />
      </div>
    </Card>
  );
}

function Spider() {
  const read = useSpiderShown();
  const { fret } = read ?? SPIDER_START;
  return (
    <Card waiting={!read} caption={`Frets ${fret} to ${fret + 3}`}>
      <SpiderCue big={false} fret={fret} />
    </Card>
  );
}

function SongChords({ title }: { title: string }) {
  const mine = useMySongs();
  const id = songByTitle(title)?.id;
  // The list holds each built-in song as last edited, which is the one the task opens.
  const song = mine.songs.find((s) => s.id === id);
  if (!song) return null;
  // The original's shapes are then a stand-in for whatever was saved, so the caption says so.
  const lost = mine.status === 'failed' ? 'The original. Your saved songs can’t be read.' : mine.unread.has(song.id) ? 'The original. Your edit can’t be read.' : null;
  return (
    <Card waiting={mine.status === 'loading'} tall={song.chords.length > 3} caption={lost ?? `${song.artist}, ${Math.round(song.bpm)} bpm`}>
      <DiagramRows names={song.chords} />
    </Card>
  );
}
