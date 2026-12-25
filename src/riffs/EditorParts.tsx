import type { Ref } from 'react';
import { ArrowCounterClockwise, Check, CircleNotch, HandTap, PencilSimple, Play, Stop, WarningCircle } from '../ui/icons';
import { Button } from '../ui/Button';
import { Kbd } from '../ui/Kbd';
import { Stepper } from '../ui/parts';
import { Seg } from '../ui/Seg';
import { beatIn } from './count';
import { DeviceOnly } from './DeviceOnly';
import { TEMPO } from './draft';
import type { Riff } from './model';

/* The riff editor's pieces around the notes: the name, how it's timed, and the prompts and buttons at its edges. */

/** Bars that are counted in more than one way, each shown as its count; every other bar has one likely reading. */
const COUNTS: Record<number, { value: string; label: string }[]> = {
  6: [{ value: '2', label: '1 + 2 +' }, { value: '3', label: '1 trip let' }],
  12: [{ value: '3', label: '1 trip let' }, { value: '4', label: '1 e + a' }],
};
// Phone footer buttons share the row in equal halves; under 360 the default padding wrapped "Play it back" onto two lines.
const TIGHT = 'flex-1 min-w-fit! whitespace-nowrap max-sm:px-4 max-narrow:gap-1.5 max-narrow:px-3';

export function NameField({ ref, name, missing, onChange, desk }: { ref: Ref<HTMLInputElement>; name: string; missing: boolean; onChange: (v: string) => void; desk: boolean }) {
  return (
    <label className={`flex min-w-0 flex-1 items-center gap-2 rounded-card bg-cell px-4 shadow-[inset_0_0_0_1px_var(--sep)] focus-within:shadow-[inset_0_0_0_2px_var(--tint)] ${desk ? 'h-12' : 'h-11'}`}>
      <PencilSimple size={18} weight="bold" className="shrink-0 text-label2" aria-hidden />
      <input ref={ref} aria-label="Riff name" aria-invalid={missing} aria-describedby={missing ? 'riff-editor-error' : undefined} value={name} onChange={(e) => onChange(e.target.value)} placeholder="Name this riff" className="h-full min-w-0 flex-1 bg-transparent text-body font-semibold text-label focus-visible:outline-hidden! placeholder:text-label3" />
    </label>
  );
}

type SettingsProps = { bpm: number; setBpm: (v: number) => void; riff: Pick<Riff, 'bar' | 'beat'> | null; recount: (bar: number, beat: number) => void; /** Puts a ready-made riff back as it came. */ restore?: () => void };
export function Settings({ bpm, setBpm, riff, recount, restore }: SettingsProps) {
  const ways = riff ? COUNTS[riff.bar] : undefined;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <Stepper label="tempo" unit="bpm" value={bpm} min={TEMPO.min} max={TEMPO.max} step={TEMPO.step} onChange={setBpm} fill="cell" />
      {ways && riff && <Seg label="How it’s counted" options={ways} value={String(beatIn(riff))} onChange={(v) => recount(riff.bar, Number(v))} className="w-56" />}
      {restore && <Button kind="plain" size="desk" onClick={restore}><ArrowCounterClockwise size={18} weight="bold" aria-hidden />Original riff</Button>}
    </div>
  );
}

export function PictureHint({ onTap }: { onTap: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-card bg-cell px-4 py-2 text-subhead">
      <span className="min-w-0 flex-1">Is your tab a picture?</span>
      <button type="button" onClick={onTap} className="press flex h-11 shrink-0 items-center gap-2 rounded-full bg-cell2 px-4 font-semibold text-tint-text"><HandTap size={18} weight="bold" aria-hidden />Tap it in</button>
    </div>
  );
}

export function LeaveAsk({ stay, leave }: { stay: () => void; leave: () => void }) {
  return (
    <div role="alert" className="b3-in mb-3 flex flex-wrap items-center gap-2.5 rounded-card bg-bad/10 p-3 pl-4 shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--bad)_45%,transparent)]">
      <WarningCircle size={20} weight="bold" className="text-bad" aria-hidden />
      <span className="min-w-0 flex-1 text-body font-semibold">Close without saving?</span>
      <Button kind="plain" size="desk" onClick={stay}>Keep editing</Button>
      <button type="button" onClick={leave} className="press flex h-11 shrink-0 items-center rounded-full bg-bad px-4 text-callout font-semibold text-on-bad">Discard</button>
    </div>
  );
}

type FooterProps = { error: string | null; ready: boolean; playing: boolean; starting: boolean; toggle: () => void; save: () => void; saves: string; desk: boolean };
export function Footer({ error, ready, playing, starting, toggle, save, saves, desk }: FooterProps) {
  return (
    <footer className={`flex shrink-0 flex-col gap-2 border-t border-sep bg-cell/70 ${desk ? 'px-6 py-4' : 'px-4 pb-[max(env(safe-area-inset-bottom),--spacing(6))] pt-3'}`}>
      {error && <p id="riff-editor-error" role="alert" className="text-subhead font-semibold text-bad">{error}</p>}
      <div className={`flex gap-2.5 ${desk ? 'items-center justify-end' : ''}`}>
        {desk && <div className="mr-auto"><DeviceOnly /></div>}
        <Button kind="tonal" onClick={toggle} disabled={!ready} className={desk ? 'w-60 whitespace-nowrap' : TIGHT}>
          {starting ? <CircleNotch size={20} weight="bold" className="animate-spin motion-reduce:animate-none" aria-hidden /> : playing ? <Stop size={20} weight="fill" aria-hidden /> : <Play size={20} weight="fill" aria-hidden />}
          {starting ? 'Loading' : playing ? 'Stop' : 'Play it back'}
          {desk && <Kbd>Space</Kbd>}
        </Button>
        <Button onClick={save} disabled={!ready} className={desk ? 'w-60 whitespace-nowrap' : TIGHT}>
          <Check size={20} weight="bold" aria-hidden />
          {saves}
          {desk && <Kbd onTint={ready}>⌘S</Kbd>}
        </Button>
      </div>
    </footer>
  );
}
