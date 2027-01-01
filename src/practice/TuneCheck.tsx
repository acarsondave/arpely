import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { usePitchFrames } from '../audio/pitch';
import { usePitchRecord } from '../audio/pitchRecord';
import { refCentsOf, REF_DEFAULT, STANDARD, type Tuning } from '../audio/tunings';
import { capoPref } from '../app/capoPref';
import { drillTuning, tuningSign } from '../app/guitarPitch';
import { useShortcuts } from '../app/shortcuts';
import { storageSentence } from '../store/db';
import { getPref, setPref } from '../store/prefs';
import { SrLive } from '../ui/feedback';
import { Check, Play, Wrench } from '../ui/icons';
import { BP, useMedia } from '../ui/media';
import { chooseTuning, tunerPrefs } from '../app/tunerPrefs';
import { DrillMeter } from './drill';
import { Act, Actions, Page, ResultTop } from './frame';
import { noteName } from '../drills/finderQuiz';
import { TuneStrings } from './TuneStrings';
import { checkedLately, heardFar, offWords, startCheck, stepCheck, stringNames, worstString } from './tuneCheck';

/**
 * The tuning check before an ear or notes drill: one pluck per string,
 * low E first. A string beyond ±10 cents leads with Tune now / Skip; all in offers Start. It never blocks
 * the drill: Skip is there from the first string. What it measured is kept for the detection to allow for.
 */
export function TuneCheck({ onStart, onTune, onClose }: { onStart: () => void; onTune: () => void; onClose: () => void }) {
  const [setup, setSetup] = useState<{ tuning: Tuning; refHz: number; capo: number; /** The tuner's own, which drills may not be able to follow. */ set: Tuning } | null>(null);
  const [check, setCheck] = useState(startCheck);
  const [note, setNote] = useState<string | null>(null);
  const goOn = useEffectEvent(onStart);
  const sideways = useMedia(`(orientation: landscape) and (max-height: ${BP.sideways}px)`); // Short desktop windows too: stacked, it needs more than 500px.

  useEffect(() => {
    // An unreadable last check only means checking again.
    const last = getPref('tuneCheck').catch((err: unknown) => console.error('Could not read the last tuning check', err));
    void Promise.all([last, tunerPrefs(), capoPref.ready()]).then(([last, tuner, capo]) => {
      const { refHz } = tuner;
      const tuning = drillTuning(tuner.tuning);
      // Checked in tune a moment ago (a second drill, a return from the tuner that fixed it): straight on.
      if (checkedLately(last ?? undefined, tuning.name, refHz, Date.now())) goOn();
      else setSetup({ tuning, refHz, capo, set: tuner.tuning });
    });
  }, []);

  const listening = setup !== null && check.at < 6;
  // Every pitch frame steps the check (~20 a second); the screen redraws only when a string settles or a far note gets named.
  const inner = useRef(check);
  const record = usePitchRecord('tuning-check', listening, { tuning: setup?.tuning.name, refHz: setup?.refHz, capo: setup?.capo });
  usePitchFrames(listening, (p) => {
    if (!setup) return;
    record.hear(p);
    const next = stepCheck(inner.current, { ...p, midiFloat: p.midiFloat && p.midiFloat - setup.capo }, setup.tuning, refCentsOf(setup.refHz));
    if (next.at !== inner.current.at) record.mark('string', `${next.at} ${next.cents[next.at - 1] ?? 0}c`);
    inner.current = next;
    if (next.at !== check.at || heardFar(next) !== heardFar(check)) setCheck(next);
  });

  const tuning = setup?.tuning ?? STANDARD;
  const finished = check.at >= 6;
  const keep = (cents: (number | null)[]) =>
    setPref('tuneCheck', { at: Date.now(), tuning: tuning.name, refHz: setup?.refHz ?? REF_DEFAULT, cents }).catch((err: unknown) => setNote(storageSentence(err, 'The tuning check')));
  const keepAll = useEffectEvent(() => keep(check.cents));
  useEffect(() => {
    if (finished) void keepAll();
  }, [finished]);
  // Skipped partway, the strings already measured are still kept (the rest unheard). A finished check is already kept.
  const skip = () => {
    if (!finished) void keep(check.cents);
    onStart();
  };

  const names = stringNames(tuning);
  const worst = finished ? worstString(check.cents) : null;
  const state = !finished ? 'listen' : worst !== null ? 'off' : 'ok';
  const lead = state === 'off' ? (worst as number) : check.at;
  const leadCents = check.cents[lead] ?? 0;
  const said = names[lead]?.said ?? '';
  const far = state === 'listen' ? heardFar(check) : null;
  // The tuner reads open strings as they sound, so the capo comes off before a string is turned.
  const capo = setup?.capo ? (state === 'off' ? 'Take the capo off to tune' : `Capo on fret ${setup.capo}`) : null;
  const hint = !setup || state === 'ok' ? '' : [tuningSign(setup.set), capo].filter(Boolean).join('. ');
  // The tuner would send the player back in the tuning that failed here.
  const tune = () => {
    if (setup && setup.set !== tuning) chooseTuning(tuning);
    onTune();
  };
  const sr = `${state === 'listen' ? `Play the ${said} string.${far === null ? '' : ` Hearing ${noteName(far)}.`}` : state === 'off' ? `${said} string ${offWords(leadCents)}.` : 'All six in tune.'}${hint && ` ${hint}.`}`;

  // Enter opens the tuner only for a measured string; a far note is a hint, and a stray key mustn't leave the check on it.
  useShortcuts({ Enter: state === 'off' ? tune : state === 'ok' ? onStart : undefined, s: setup && state !== 'ok' ? skip : undefined, Escape: onClose });
  // Until the settings are read (and the check may not be needed at all), only the frame shows: no blank
  // screen, and close still works, but no string is asked for that may never be measured.
  // The note's live region is here already, so a note that arrives with the settings is announced.
  if (!setup) return <Page><SrLive>{''}</SrLive><ResultTop title="Tuning check" onClose={onClose} /></Page>;

  return (
    <Page sr={sr}>
      <SrLive>{note ?? ''}</SrLive>
      <ResultTop title="Tuning check" onClose={onClose} />
      {/* A phone on its side has no height for the stack: the string asked for sits beside the strings. */}
      <div className={`mx-auto w-full max-w-(--result-w) min-h-0 flex-1 ${sideways ? 'grid grid-cols-[2fr_3fr] content-center items-start gap-x-6' : 'flex flex-col justify-center gap-6'}`}>
        <div className="flex flex-col items-center gap-2 text-center">
          <span className={`glyph-song ${sideways ? '[--glyph-song:var(--glyph-note)]' : ''} grid h-[0.86em] place-items-center`}>{state === 'ok' ? <Check size={sideways ? 80 : 96} weight="bold" className="fx-pop text-ok" aria-hidden /> : names[lead]?.chip}</span>
          <span className="text-title3 font-semibold text-label2 flat-phone:text-subhead">{state === 'listen' ? `Play the ${said} string` : state === 'off' ? offWords(leadCents) : 'In tune'}</span>
          {/* Held while empty, as the meter below is, so listening, off and in tune line up. A failed save hangs in the same gap, clear of the strings and buttons. */}
          <span className="relative min-h-lh w-full text-footnote">
            {(far !== null || (hint && !note)) && <span className={far !== null ? 'fx-pop inline-block font-semibold text-tint-text' : 'text-label2'} aria-hidden>{[far !== null && `Hearing ${noteName(far)}`, hint].filter(Boolean).join('. ')}</span>}
            {note && far === null && <span className="absolute inset-x-0 top-0 line-clamp-2 text-label2" aria-hidden>{note}</span>}
          </span>
        </div>
        <div className={sideways ? 'flex flex-col gap-4' : 'contents'}>
          <TuneStrings names={names} cents={check.cents} at={check.at} />
          <div className="h-6">{state === 'listen' && <DrillMeter fx="listening" />}</div>
        </div>
      </div>
      <Actions bounded>
        {state === 'off' || far !== null ? (
          <>
            <Act label="Skip" keys="S" onClick={skip} />
            <Act kind="primary" icon={<Wrench size={20} weight="bold" aria-hidden />} label="Tune now" keys={state === 'off' ? 'Enter' : undefined} onClick={tune} />
          </>
        ) : state === 'ok' ? (
          <Act kind="primary" icon={<Play size={22} weight="fill" aria-hidden />} label="Start" keys="Enter" onClick={onStart} />
        ) : (
          <Act kind="quiet" label="Skip the check" keys="S" onClick={skip} />
        )}
      </Actions>
    </Page>
  );
}
