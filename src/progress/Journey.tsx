import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MODULES } from '../plan/curriculum';
import { storageSentence } from '../store/db';
import { library, type LibraryState } from '../store/library';
import { Button } from '../ui/Button';
import { CheckCircle, HandPalm, MapPin } from '../ui/icons';
import { motionTiming, useDesktop, useReducedMotion } from '../ui/media';
import { Claim } from './ClaimSheet';
import { isChordCheck, openChordCheck } from '../app/chordCheck';
import { useSearch } from '../app/router';
import { claimDelta, claimFrom, journeyView, unclaim, type JourneyModule } from './journey';
import { ModuleDetail } from './ModuleDetail';
import { Panel } from './Panel';

type RailProps = { modules: JourneyModule[]; shown: number | null; unset: boolean; desk: boolean; onPick: (n: number) => void; first?: React.Ref<HTMLButtonElement>; glow?: React.Ref<HTMLSpanElement> };

function Rail({ modules, shown, unset, desk, onPick, first, glow }: RailProps) {
  return (
    <ol className={`relative ${desk ? '-mx-2 -mt-1' : ''}`} aria-label="Course, grade 1">
      {/* Lit once when "Pick a module" sends you here: focus moved from code draws no ring on touch. */}
      <span ref={glow} className={`pointer-events-none absolute inset-0 ${desk ? 'rounded-xl' : 'rounded-2xl'} bg-[color-mix(in_oklab,var(--tint)_14%,transparent)] opacity-0`} aria-hidden />
      <span className={`absolute top-6 bottom-6 w-0.5 rounded-full bg-cell2 ${desk ? 'left-7.25' : 'left-5.25'}`} aria-hidden />
      {modules.map((m, i) => {
        const now = m.state === 'now';
        const done = m.state === 'done';
        const on = m.n === shown;
        return (
          <li key={m.n} className="relative">
            <button
              ref={i === 0 ? first : undefined}
              type="button"
              onClick={() => onPick(m.n)}
              aria-current={now ? 'step' : undefined}
              aria-pressed={unset ? undefined : on}
              aria-haspopup={unset ? 'dialog' : undefined}
              className={`flex w-full items-center gap-3 text-left ${desk ? 'min-h-12 rounded-xl px-2 focus-visible:-outline-offset-2!' : 'press min-h-13 rounded-2xl pr-2'} ${on ? 'bg-tint-bg' : desk ? 'hover-fill' : ''}`}
            >
              <span className={`relative z-1 ml-1.25 grid size-8.5 shrink-0 place-items-center rounded-full text-footnote font-bold ${done ? 'bg-ok text-white dark:text-black' : now ? 'bg-tint text-on-tint' : 'bg-cell2 text-label2'}`}>
                {done ? <CheckCircle size={20} weight="fill" role="img" aria-label="Done" /> : now ? <MapPin size={18} weight="fill" role="img" aria-label="You are here" /> : <span className="num">{m.n}</span>}
              </span>
              <span className={`line-clamp-2 min-w-0 flex-1 text-callout leading-tight ${now ? 'font-semibold' : done ? '' : 'text-label2'}`}>
                <span className="num">{m.n}</span> · {m.title}
              </span>
              {now && (
                <span className="num shrink-0 text-footnote font-semibold text-tint-text">
                  {m.done}/{m.skills.length}
                  <span className="sr-only"> skills done</span>
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function Journey({ s }: { s: LibraryState }) {
  const desk = useDesktop();
  const v = useMemo(() => journeyView(s, new Date()), [s]);
  const [picked, setPicked] = useState<number | null>(null);
  // The claimed module stays set after close so the sheet keeps its content while it leaves.
  const [claim, setClaim] = useState<JourneyModule | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The chords the last claim added, so Undo takes back only those.
  const [undo, setUndo] = useState<{ n: number; added: string[] } | null>(null);
  const detail = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const glow = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  const [said, setSaid] = useState('');

  const shownN = picked ?? v.place;
  const shown = v.modules.find((m) => m.n === shownN);
  const next = v.place !== null && v.place < MODULES.length ? v.modules[v.place] : undefined;

  // Placed by the chord check: say where, and land on the module now shown (the button that opened it has gone).
  // Runs as the check closes (a reload on it included): until then the app behind it is inert and can't take focus.
  const checkOpen = isChordCheck(useSearch());
  // The place when the check opened: closing it announces only a placement it made.
  const before = useRef<number | null | undefined>(undefined);
  useEffect(() => {
    if (checkOpen) {
      if (before.current === undefined) before.current = v.place;
      return;
    }
    const was = before.current;
    before.current = undefined;
    if (was !== null || v.place === null) return;
    const n = v.place;
    requestAnimationFrame(() => {
      setSaid(`Starting at Module ${n}`);
      document.querySelector<HTMLElement>(`section[aria-label="Module ${n}"] h2`)?.focus({ preventScroll: true });
    });
  }, [checkOpen, v.place]);

  const ask = (m: JourneyModule) => {
    setClaim(m);
    setError(null);
    setOpen(true);
  };
  const pick = (n: number) => {
    const m = v.modules.find((x) => x.n === n);
    if (!m) return;
    // Unplaced, picking a module is saying where you are.
    if (v.place === null) return ask(m);
    setPicked(n);
    if (desk) return;
    // The detail sits above the rail on phone: bring it in and move focus with it, so it's read out.
    detail.current?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
    detail.current?.querySelector('h2')?.focus({ preventScroll: true });
  };
  const confirm = () => {
    if (!claim || busy) return;
    setBusy(true);
    const n = claim.n;
    // Worked out inside the write, so it can't race a routine edit or another tab.
    let added: string[] = [];
    library.setKnownChords((s) => {
      const d = claimDelta(s, n);
      added = d.added;
      return d.next;
    }).then(
      () => {
        setUndo({ n, added });
        setSaid(`Module ${n} marked known`);
        setBusy(false);
        setOpen(false);
        setPicked(null);
      },
      (e: unknown) => {
        setBusy(false);
        setError(storageSentence(e, 'Your modules'));
      },
    );
  };

  const takeBack = () => {
    if (!undo || busy) return;
    setBusy(true);
    library.setKnownChords((s) => unclaim(s, undo.added)).then(
      () => {
        // The row and its button unmount next: land focus on the module just unmarked, and say so.
        first.current?.closest('ol')?.querySelectorAll('button')[undo.n - 1]?.focus();
        setSaid(`Module ${undo.n} unmarked`);
        setUndo(null);
        setError(null);
        setBusy(false);
      },
      (e: unknown) => {
        setBusy(false);
        setError(storageSentence(e, 'Your modules'));
      },
    );
  };
  const pickModule = useCallback(() => {
    first.current?.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    first.current?.focus({ preventScroll: true });
    // Opacity only, so it stays under reduced motion: with the scroll made instant it's the one cue left.
    // The peak is held so it still shows once a smooth scroll lands.
    glow.current?.getAnimations().forEach((a) => a.cancel());
    // Easing per segment, so the held stretch isn't squeezed by one curve across the whole pulse.
    const { duration, easing } = motionTiming('--dur-pulse', '--ease-in-out');
    glow.current?.animate([{ opacity: 0, easing }, { opacity: 1, offset: 0.35 }, { opacity: 1, offset: 0.6, easing }, { opacity: 0 }], { duration });
  }, [reduce]);
  // Sent from the Overview's "Pick where you are": land on the rail, one tap from the claim, not on the card that asks again.
  useEffect(() => {
    if (!(history.state as { pickModule?: boolean } | null)?.pickModule) return;
    history.replaceState(null, '', location.href);
    pickModule();
  }, [pickModule]);
  const unset = v.place === null;
  const where = (
    <section aria-label="Where you are" className={`flex flex-col items-center bg-cell text-center card-edge ${desk ? 'col-span-3 rounded-card py-14 xl:col-span-8' : 'rounded-panel p-5'}`}>
      <span className={`dashed grid place-items-center rounded-full text-label2 ${desk ? 'size-20' : 'size-16'}`}>
        <MapPin size={desk ? 36 : 30} weight="bold" aria-hidden />
      </span>
      <h2 className={`font-bold tracking-tight ${desk ? 'mt-4 text-title2' : 'mt-3 text-title3'}`}>Where are you?</h2>
      <div className={`flex w-full flex-col gap-2.5 ${desk ? 'mt-6 max-w-80' : 'mt-4'}`}>
        <Button size={desk ? 'desk' : 'md'} onClick={openChordCheck}>
          Play what you know
        </Button>
        <Button kind="tonal" size={desk ? 'desk' : 'md'} onClick={pickModule}>
          Pick a module
        </Button>
      </div>
    </section>
  );
  const course = (
    <Panel desk={desk} title="Course" hint="Grade 1" className={desk ? 'col-span-3 xl:col-span-4' : ''}>
      <Rail modules={v.modules} shown={unset ? null : shownN} unset={unset} desk={desk} onPick={pick} first={first} glow={glow} />
      {/* Mounted from the start: screen readers skip text a live region is born with. */}
      <p role="status" className="sr-only">{said}</p>
      {undo && (
        <div className="mt-2 flex min-h-11 items-center gap-3 rounded-2xl bg-cell2/60 pl-4 pr-1 text-footnote text-label2">
          <span className="num min-w-0 flex-1 truncate">Module {undo.n} marked known</span>
          <button type="button" onClick={takeBack} aria-disabled={busy} className={`shrink-0 rounded-full px-3 text-subhead font-semibold text-tint-text ${desk ? 'hover-fill h-9' : 'press h-11'}`}>
            Undo
          </button>
        </div>
      )}
      {error && !open && <p role="alert" className="mt-2 text-footnote text-bad">{error}</p>}
      {next && (
        <button type="button" onClick={() => ask(next)} className={`mt-2 flex h-11 w-full items-center justify-center gap-1.5 rounded-full text-subhead font-semibold text-tint-text ${desk ? 'hover-fill' : 'press'}`}>
          <HandPalm size={18} weight="fill" aria-hidden />I already know Module {next.n}
        </button>
      )}
    </Panel>
  );
  const body = unset ? where : shown && <ModuleDetail m={shown} desk={desk} className={desk ? 'col-span-3 xl:col-span-8' : ''} />;
  return (
    <>
      {desk ? (
        <div className="grid grid-cols-6 items-start gap-4 xl:grid-cols-12">
          {course}
          {body}
        </div>
      ) : (
        <div className="space-y-4">
          <div ref={detail} className="scroll-mt-4">{body}</div>
          {course}
        </div>
      )}
      {claim && <Claim m={claim} from={claimFrom(s, claim.n)} desk={desk} open={open} busy={busy} error={error} onClose={() => !busy && setOpen(false)} onConfirm={confirm} />}
    </>
  );
}
