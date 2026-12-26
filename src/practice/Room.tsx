import { useEffect, useId, useState } from 'react';
import { ArrowsLeftRight, ArrowsClockwise, CaretRight, Play } from '../ui/icons';
import { navigate, ROUTES } from '../app/router';
import { clearRun } from '../plan/run';
import { setSessionPlan } from '../plan/session';
import { library, useLibrary, type LibraryState } from '../store/library';
import { drillOf, type DrillKind } from '../store/model';
import { Button } from '../ui/Button';
import { Chord } from '../ui/Chord';
import { useDesktop } from '../ui/media';
import { PaneHeader } from '../ui/panes';
import { DrillTile } from '../ui/parts';
import { nextPair, openingPair, pairPlan, roomChords, type Pair } from './room';

type Group = { title: string; drills: readonly DrillKind[] };

/** Two columns of about the same height, so neither leaves a hole. */
const COLUMNS: readonly (readonly Group[])[] = [
  [
    { title: 'Chords', drills: ['changes', 'trainer', 'rotation', 'reinforce'] },
    { title: 'Fingers', drills: ['scales', 'spider'] },
  ],
  [
    { title: 'Rhythm', drills: ['timing', 'pattern', 'picking'] },
    { title: 'Notes and ear', drills: ['finder', 'circle', 'ear'] },
  ],
];

function start(pair: Pair) {
  clearRun();
  setSessionPlan(pairPlan(pair, Date.now()));
  navigate(ROUTES.practice.path);
}

// Any drill's own mark for a setup opened from a list: its close button steps back here.
const open = (kind: DrillKind) => navigate(`${ROUTES.drills.path}?d=${kind}`, { state: { fromPicker: true } });

function hintOf(lib: LibraryState, slowest?: number): string {
  if (lib.status === 'failed') return "Couldn't read your chords. Showing all.";
  return slowest === undefined ? 'One minute, back and forth' : `Your slowest, ${slowest} a minute last time`;
}

/** Two chords to change between, for a minute. Tap a shape, then the chord to put there. */
function PairCard({ lib }: { lib: LibraryState }) {
  const swapId = useId();
  const pool = roomChords(lib);
  const [opening] = useState(() => openingPair(lib));
  const [pair, setPair] = useState<Pair>(opening.pair);
  const [side, setSide] = useState<0 | 1>(0);
  const others = pool.filter((name) => !pair.includes(name));
  const put = (name: string) => {
    setPair(side === 0 ? [name, pair[1]] : [pair[0], name]);
    setSide(side === 0 ? 1 : 0);
  };
  return (
    <>
      <p className="num text-subhead text-label2">{hintOf(lib, pair === opening.pair ? opening.perMin : undefined)}</p>
      <div className="my-auto flex items-center justify-center gap-2 py-3">
        {pair.map((name, i) => (
          <div key={i} className="contents">
            {i === 1 && <ArrowsLeftRight size={24} weight="bold" className="shrink-0 text-label3-graphic" aria-hidden />}
            <button
              type="button"
              aria-pressed={side === i}
              aria-label={`${i ? 'To' : 'From'} ${name}`}
              onClick={() => setSide(i ? 1 : 0)}
              className={`press flex max-w-52 min-w-0 flex-1 flex-col items-center rounded-card px-3 pt-3 pb-1 ${side === i ? 'bg-tint/8 shadow-[inset_0_0_0_2px_var(--tint)]' : 'hover-fill bg-cell2'}`}
            >
              <span className="text-title1 font-bold">{name}</span>
              <span className="w-full max-w-36">
                <Chord name={name} fit />
              </span>
            </button>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2.5">
        <Button className="flex-auto" onClick={() => start(pair)}>
          <Play size={18} weight="fill" aria-hidden />
          Play {pair[0]} to {pair[1]}
        </Button>
        {others.length > 0 && (
          <Button kind="neutral" onClick={() => setPair(nextPair(pool, pair))}>
            <ArrowsClockwise size={20} weight="bold" className="text-tint" aria-hidden />
            New pair
          </Button>
        )}
      </div>
      {others.length > 0 && (
        <>
          <p id={swapId} className="mt-5 mb-2 text-center text-footnote text-label2">
            Swap {pair[side]} for
          </p>
          <div role="group" aria-labelledby={swapId} className="flex flex-wrap justify-center gap-2">
            {others.map((name) => (
              <button key={name} type="button" onClick={() => put(name)} className="press hover-fill h-11 min-w-11 rounded-full bg-cell2 px-3 text-callout font-bold text-label">
                {name}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function DrillGroup({ title, drills }: Group) {
  return (
    <section aria-label={title} className="overflow-hidden rounded-card bg-cell px-3.5 card-edge">
      <h2 className="pt-3.5 pb-1.5 text-subhead font-semibold text-label2">{title}</h2>
      <ul className="-mx-3.5">
        {drills.map((kind) => (
          <li key={kind} className="border-b border-sep last:border-b-0">
            <button type="button" onClick={() => open(kind)} className="hover-fill press flex min-h-13 w-full items-center gap-3 px-3.5 py-2 text-left focus-visible:-outline-offset-2!">
              <DrillTile drill={kind} size={30} />
              <span className="min-w-0 flex-1 text-callout font-semibold">{drillOf(kind).label}</span>
              <CaretRight size={16} weight="bold" className="text-label3" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Practice with no session: play something now, outside the routine. Today is the plan; this is the instrument.
 * A pair of chords starts in one tap, every other drill opens its setup, and nothing here ticks the routine.
 */
export function Room() {
  const lib = useLibrary();
  const desktop = useDesktop();
  useEffect(() => {
    void library.load();
  }, []);
  return (
    <div className={desktop ? 'px-(--pad-desk-x) pt-5 pb-8' : ''}>
      {desktop && <PaneHeader title="Practice" className="mb-5" />}
      <div className="grid gap-5 lg:grid-cols-[2fr_3fr]">
        <section aria-label="Chord change" className="flex min-h-110 flex-col rounded-panel bg-cell p-5 card-edge">
          <h2 className="text-title2 font-bold">Chord change</h2>
          {/* The pair is chosen from saved counts, so it waits for them rather than swapping under a finger. */}
          {lib.status !== 'loading' && <PairCard lib={lib} />}
        </section>
        <div className="grid content-start gap-5 sm:grid-cols-2">
          {COLUMNS.map((groups, i) => (
            <div key={i} className="flex flex-col gap-5">
              {groups.map((g) => (
                <DrillGroup key={g.title} {...g} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
