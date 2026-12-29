import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp } from '../ui/icons';
import { useDrillRecord } from '../audio/drillRecord';
import { useHeardNotes } from '../audio/notes';
import { useInputState } from '../audio/browser';
import { useShortcuts } from '../app/shortcuts';
import { keepClick } from '../drills/lastSetup';
import type { Outcome } from '../plan/run';
import type { Task } from '../store/model';
import { SrLive } from '../ui/feedback';
import { useDesktop } from '../ui/media';
import { useStopwatch } from './clock';
import { DrillMeter } from './drill';
import { noteName } from '../drills/finderQuiz';
import type { SessionBar } from './coachBar';
import { DrillActs, Foot } from './drillFoot';
import { mmss, Page, ResultTop, Top } from './frame';
import { MetronomeControl, useDrillTempo } from './metronome';
import { scaleTempo } from './tempoKeys';
import { Said, type Says } from './playbackParts';
import { AUTO_NEXT, Result, ResultActions, SaveNote, useAutoNext, useOnEnd } from './result';
import { missDot, runDot, ScaleNeck, type NeckDot } from '../drills/scaleNeck';
import { cleanOf, evenness, freshPass, gapsOf, hear, nextPass, playedBpm, scaleName, scaleSequence, spoken, spotName, type Pass, type ScaleConfig } from '../drills/scales';

const TITLE = 'Scales';
export const SCALES_UNIT = 'notes';

type ScalesProps = {
  task: Task;
  cfg: ScaleConfig;
  coached: boolean;
  nextLabel?: string | null;
  session?: SessionBar;
  last?: number;
  best?: number;
  onSettle: (outcome: Outcome, seconds: number, score?: { value: number; unit: string; best: boolean }) => void;
  onNext: () => void;
  onSkipNext: () => void;
  onEnd: () => void;
  note?: string | null;
};

/** A pill line, kept for this many more clean notes so it can be read while playing on. */
type Line = { kind: Says; text: string; say: string; id: number; left: number } | null;
const LINE_NOTES = 3;

/** Scales: the scale in one position, up and/or down, over and over; each pass graded by note, in order. */
export function Scales({ task, cfg, coached, nextLabel, session, last, best, onSettle, onNext, onSkipNext, onEnd, note }: ScalesProps) {
  const desk = useDesktop();
  const total = task.seconds;
  const [held, setPhase] = useState<'running' | 'paused'>('running');
  const [played, reset] = useStopwatch(held === 'running', total);
  const left = Math.max(0, total - played);
  const over = played >= total;
  const running = held === 'running' && !over;
  const [epoch, setEpoch] = useState(0);

  const [{ seq, upLength }] = useState(() => scaleSequence(cfg));
  const n = seq.length;
  const [pass, setPass] = useState<Pass>(() => freshPass(n));
  // The score is the best pass, and evenness spans the whole run, so finished passes are kept.
  const [bests, setBests] = useState<number[]>([]);
  const [heardAny, setHeardAny] = useState(false);
  const [banked, setBanked] = useState<number[]>([]);
  const [line, setLine] = useState<Line>(null);
  const [miss, setMiss] = useState<NeckDot | null>(null);

  const record = useDrillRecord(`${task.id}|scales`, epoch, over);
  useEffect(() => {
    if (!running) return;
    record.start(() => ({ kind: 'scales', targets: seq.map((x) => spotName(x)), pool: [], capo: null, settings: { ...cfg } }), { key: `${task.id}|scales`, epoch });
  }, [running, record, task.id, epoch, seq, cfg]);

  // A click a note, the bar line accented, at a tempo kept per scale and position (the rules in tempo.ts).
  const pace = scaleTempo(cfg);
  const tempo = useDrillTempo(pace.key, pace.start, cfg.click, (on) => keepClick('scalesConfig', on));
  const micLive = useInputState().status === 'live';

  const onNote = (midi: number, _cents: number, at: number) => {
    if (!running) return;
    const h = hear(seq, pass, midi, at);
    record.log?.mark('heard', `${noteName(midi)} ${h.kind}`);
    const want = seq[pass.at];
    const say = (kind: Says, text: string, sr: string) => setLine((l) => ({ kind, text, say: sr, id: (l?.id ?? 0) + 1, left: LINE_NOTES }));
    if (h.kind === 'wrong') {
      setMiss(want ? missDot(cfg, want, midi, noteName(midi)) : null);
      setHeardAny(true);
      say('miss', `Heard ${noteName(midi)}`, spoken(`Heard ${noteName(midi)}, not ${want ? spotName(want) : ''}. Keep going.`));
      setPass(h.pass);
      return;
    }
    if (h.pass === pass) return;
    setHeardAny(true);
    setMiss(null);
    if (h.kind === 'skip') {
      const names = h.skipped.map((i) => spotName(seq[i] as (typeof seq)[number])).join(', ');
      say('tip', `Skipped ${names} · keep going`, spoken(`Skipped ${names}. Keep going.`));
    } else setLine((l) => (l && l.left > 1 ? { ...l, left: l.left - 1 } : null));
    if (h.pass.at < n) return setPass(h.pass);
    const clean = cleanOf(h.pass);
    setBanked((b) => [...b, ...gapsOf(h.pass)]);
    record.log?.mark('pass', `${clean}/${n}`);
    setBests((b) => [...b, clean]);
    say(clean === n ? 'ok' : 'tip', `${clean}/${n} clean`, `${clean} of ${n} clean.`);
    setPass(nextPass(seq, h.pass));
  };
  useHeardNotes(running, onNote);

  const allGaps = [...banked, ...gapsOf(pass)];
  const score = Math.max(cleanOf(pass), ...bests);
  // The best before this take, read live until the take ends and held from then (as the spider does):
  // once the take is saved, the library's best includes it and the trophy would go.
  const [heldBest, setHeldBest] = useState<{ v: number | undefined } | null>(null);
  const before = heldBest ? heldBest.v : best;
  const result = !heardAny ? 'zero' : before === undefined ? 'first' : score > before ? 'best' : 'normal';
  useOnEnd(over, () => {
    setHeldBest({ v: best });
    onSettle('done', total, result === 'zero' ? undefined : { value: score, unit: SCALES_UNIT, best: result === 'best' });
    tempo.settle(result === 'zero' ? undefined : score);
  });
  const [auto, restartAuto] = useAutoNext(coached && over && !note, onNext);

  // A pause would read as one long gap, so the pass so far is banked and its timing starts afresh.
  const pause = () => {
    if (held === 'running') {
      setBanked((b) => [...b, ...gapsOf(pass)]);
      setPass((p) => ({ ...p, times: p.times.map(() => null) }));
    }
    setPhase((p) => (p === 'running' ? 'paused' : 'running'));
  };
  const again = () => {
    reset();
    setHeldBest(null);
    setBanked([]);
    setBests([]);
    setHeardAny(false);
    setPass(freshPass(n));
    setLine(null);
    setMiss(null);
    setEpoch((e) => e + 1);
    restartAuto();
    setPhase('running');
  };
  const skip = coached ? { s: onSkipNext } : {};
  useShortcuts(over ? { a: again, Enter: onNext, Escape: session?.exit ?? onEnd, ...skip } : { Space: pause, ...(micLive ? { m: tempo.toggle } : {}), Escape: onEnd, ...skip }, { modal: false });

  const even = evenness(allGaps);
  if (over) {
    const bpm = playedBpm(allGaps);
    const sr = result === 'zero' ? 'No notes heard.' : `${score} of ${n} notes.${even === null ? '' : ` Evenness ${even} percent.`}${result === 'best' ? ' New best.' : ''}`;
    const stat = (v: string, l: string) => (
      <div className="flex flex-col items-center gap-1 rounded-card bg-cell py-4">
        <span className="num text-title1 font-bold">{v}</span>
        <span className="text-footnote font-semibold text-label2">{l}</span>
      </div>
    );
    return (
      <Page>
        {session ? session.top : <ResultTop title={TITLE} onClose={onEnd} />}
        <Result
          kind={result}
          value={score}
          unit={`/${n}`}
          last={last}
          best={before}
          sr={sr}
          zeroLine="No notes heard"
          extra={
            result === 'zero' ? undefined : (
              <div className="grid w-full grid-cols-2 gap-2">
                {stat(even === null ? '–' : `${even}%`, 'Evenness')}
                {stat(bpm === null ? '–' : `${bpm}`, 'bpm')}
              </div>
            )
          }
        />
        <SaveNote note={note} />
        {coached && nextLabel !== undefined ? <ResultActions coached next={nextLabel ?? 'Finish'} left={auto} of={AUTO_NEXT} onAgain={again} onNext={onNext} onSkip={onSkipNext} /> : <ResultActions onAgain={again} onDone={onNext} />}
      </Page>
    );
  }

  const paused = held === 'paused';
  // Up and back down plays each spot twice; the neck shows the leg being played (the top note is shared).
  const downLeg = cfg.up && cfg.down && pass.at >= upLength;
  const [from, to] = downLeg ? [upLength - 1, n] : cfg.up && cfg.down ? [0, upLength] : [0, n];
  const dots: NeckDot[] = seq.slice(from, to).map((x, i) => runDot(cfg, x, pass.marks[from + i] ?? 'todo', from + i === pass.at));
  if (miss) dots.push(miss);
  // Clean notes, the measure the result grades, so the live count and the result never disagree.
  const got = cleanOf(pass);
  // Only what changes the plan is spoken (a miss, a skip, a pass, a pause), not every note as it lands.
  const sr = paused ? `Paused, ${got} of ${n} clean.` : line ? line.say : '';
  const ways = (
    <>
      {cfg.up && (
        <span className="flex items-center gap-1">
          <ArrowUp size={16} weight="bold" aria-hidden />
          Up
        </span>
      )}
      {cfg.up && cfg.down && <span className="text-label3">·</span>}
      {cfg.down && (
        <span className="flex items-center gap-1">
          <ArrowDown size={16} weight="bold" aria-hidden />
          Down
        </span>
      )}
    </>
  );

  return (
    <Page>
      <SrLive>{sr}</SrLive>
      <Top title={TITLE} clock={mmss(left)} clockLabel={`${left} seconds left`} capo end={desk ? undefined : { label: 'End', onClick: onEnd }} rail={session?.rail(total ? played / total : 0)} />
      <div className="mx-auto flex min-h-0 w-full flex-1 flex-col justify-evenly gap-4 py-2 tiny-phone:gap-2 tiny-phone:py-1 sideways:grid sideways:grid-cols-2 sideways:content-center sideways:items-center sideways:gap-x-6">
        <div className="flex items-end justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-2">
            {/* Wraps instead of cutting off: "G minor pentatonic" beside the count overflows at 320. */}
            <span className="text-title2 leading-tight font-bold text-balance">{scaleName(cfg)}</span>
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-callout font-semibold text-label2">
              {ways}
            </span>
          </div>
          <span className="num shrink-0 leading-none font-bold tracking-tight" style={{ fontSize: 'var(--count-drill)' }}>
            {got}
            <span className="text-title2 text-label2">/{n}</span>
          </span>
        </div>
        <div className="sideways:col-start-2 sideways:row-span-2 sideways:row-start-1">
          <ScaleNeck cfg={cfg} dots={dots} snug="phone" />
        </div>
        <div className="flex h-10 items-center justify-center">{line ? <Said key={line.id} kind={line.kind}>{line.text}</Said> : <div className="w-full"><DrillMeter fx="listening" /></div>}</div>
      </div>
      <Foot above={<MetronomeControl tempo={tempo} running={running} live={micLive} run={epoch} tone="strum" bar />}>
        <DrillActs paused={paused} coached={coached} onPause={pause} onAgain={again} onSkip={onSkipNext} onEnd={onEnd} />
      </Foot>
    </Page>
  );
}
