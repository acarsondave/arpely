import { useState } from 'react';
import { ChartLineUp, Metronome } from '../ui/icons';
import type { Task } from '../store/model';
import { Seg } from '../ui/Seg';
import { useDesktop } from '../ui/media';
import { BpmStepper } from './bpmStepper';
import { Setup } from './setup';
import { setPref } from '../store/prefs';
import { SPIDER_BPM, SPIDER_FRETS, type SpiderConfig } from '../drills/spider';

export { useSpiderPref } from '../drills/lastSetup';

export const keepSpiderPref = (cfg: SpiderConfig) => setPref('spiderConfig', cfg).catch((err: unknown) => console.warn('The spider setup could not be kept for next time.', err));

const pill = (on: boolean) => `press flex h-12 items-center gap-2 rounded-full px-4 text-callout font-semibold disabled:opacity-40 ${on ? 'bg-tint/15 text-tint-text shadow-[inset_0_0_0_2px_var(--tint)]' : 'bg-cell text-label shadow-[inset_0_0_0_1px_var(--sep)]'}`;

/** The four fingers, one fret each: the walk at rest, as the live screen draws it. */
function Fingers({ fret, big }: { fret: number; big: boolean }) {
  return (
    <div className={`grid w-full grid-cols-4 ${big ? 'gap-3' : 'gap-2'}`} role="img" aria-label={`Fingers 1 to 4 on frets ${fret} to ${fret + 3}`}>
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className={`flex flex-col items-center justify-center rounded-xl bg-cell2 text-label ${big ? 'h-32' : 'h-16'}`}>
          <span className={`leading-none font-bold ${big ? 'text-display-s' : 'text-title1'}`}>{i + 1}</span>
          <span className={`num mt-1 font-semibold text-label2 ${big ? 'text-subhead' : 'text-caption'}`}>fret {fret + i}</span>
        </span>
      ))}
    </div>
  );
}

/** Spider: the tempo, the fret the walk starts on, the click, and the ramp (which needs the click). */
export function SpiderSetup({ task, spider, onStart, onClose }: { task: Task; spider: SpiderConfig; onStart: (done: { task: Task; spider: SpiderConfig }) => void; onClose: () => void }) {
  const desk = useDesktop();
  const [cfg, setCfg] = useState<SpiderConfig>(spider);
  const fingers = (
    <div className={`w-full rounded-panel bg-cell ${desk ? 'max-w-(--setup-preview-w) p-5' : 'p-4'}`}>
      <Fingers fret={cfg.fret} big={desk} />
    </div>
  );
  return (
    <Setup
      title="Spider"
      seconds={task.seconds}
      onClose={onClose}
      onStart={() => onStart({ task, spider: cfg })}
      preview={fingers}
      form={
        <>
          {!desk && fingers}
          <BpmStepper bpm={cfg.bpm} onChange={(bpm) => setCfg((c) => ({ ...c, bpm }))} min={SPIDER_BPM.min} max={SPIDER_BPM.max} step={SPIDER_BPM.step} />
          <Seg label="Fret" tone="neutral" value={String(cfg.fret)} onChange={(v) => setCfg((c) => ({ ...c, fret: Number(v) }))} options={SPIDER_FRETS.map((n) => ({ value: String(n), label: `Fret ${n}` }))} />
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" aria-pressed={cfg.click} onClick={() => setCfg((c) => ({ ...c, click: !c.click }))} className={pill(cfg.click)}>
              <Metronome size={18} weight="bold" aria-hidden />
              Click
            </button>
            <button type="button" aria-pressed={cfg.click && cfg.ramp} aria-label={`Ramp +${SPIDER_BPM.step} bpm after 4 clean strings`} disabled={!cfg.click} onClick={() => setCfg((c) => ({ ...c, ramp: !c.ramp }))} className={pill(cfg.click && cfg.ramp)}>
              <ChartLineUp size={18} weight="bold" aria-hidden />
              Ramp +{SPIDER_BPM.step}
            </button>
          </div>
        </>
      }
    />
  );
}
