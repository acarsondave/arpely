import { useState } from 'react';
import { EarPartPicture, earCaption, earToday } from '../drills/earToday';
import { minutes, partName, STEP_NAMES } from '../drills/earPlan';
import { addRuns } from '../ear/path';
import { storageSentence } from '../store/db';
import { library, useLibrary } from '../store/library';
import type { Task } from '../store/model';
import { Check, Ear, HandTap, Microphone } from '../ui/icons';
import { InfoTip } from '../ui/InfoTip';
import { Seg } from '../ui/Seg';
import { EarAbout } from './EarAbout';
import { useEarQuiet } from './earQuiet';
import { CloseButton, Top } from './frame';
import { Setup } from './setup';

/** On a short screen the step you are on can start out behind the Start button. */
const showStep = (li: HTMLLIElement | null) => li?.scrollIntoView?.({ block: 'nearest' });

/**
 * Ear training's setup: what today is for, and the path it's on. The path moves by itself; a step picked here
 * is where it goes on from, kept in the log once Start is pressed.
 */
export function EarSetup({ task, onStart, onClose }: { task: Task; onStart: () => void; onClose: () => void }) {
  const { earLog } = useLibrary();
  const quiet = useEarQuiet();
  const [now] = useState(() => Date.now());
  const [picked, setPicked] = useState<number | null>(null);
  const [lesson, setLesson] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const own = earToday(earLog, now, task.seconds).step;
  const { part, step, parts } = picked === null ? earToday(earLog, now, task.seconds) : earToday(addRuns(earLog, [{ at: now, kind: 'go', to: picked }]), now, task.seconds);

  if (lesson) return <EarAbout top={<Top title="Root and fifth" extra={<CloseButton onClick={() => setLesson(false)} />} />} done="Got it" onDone={() => setLesson(false)} onClose={() => setLesson(false)} />;

  const start = () => {
    if (picked === null) return onStart();
    library.addEarRuns([{ at: Date.now(), kind: 'go', to: picked }]).then(onStart, (err: unknown) => {
      console.error('The step picked could not be kept.', err);
      setFailed(storageSentence(err, 'The step'));
    });
  };
  return (
    <Setup
      title={task.title}
      seconds={task.seconds}
      onClose={onClose}
      onStart={start}
      error={failed && <p role="alert" className="text-callout font-semibold text-bad">{failed}</p>}
      preview={
        <div className="flex w-full max-w-(--setup-preview-w) flex-col gap-8">
          <EarPartPicture part={part} step={step} />
          <ul className="flex flex-col gap-2 text-title3 font-semibold">
            {parts.map((p, i) => (
              <li key={i} className="flex justify-between gap-4">
                {partName(p)}
                <span className="num font-normal text-label2">{minutes(p.seconds)}</span>
              </li>
            ))}
          </ul>
        </div>
      }
      form={
        <>
          <h2 className="text-center text-title2 leading-tight font-bold text-balance">{earCaption(part)}</h2>
          <ol className="grid grid-cols-2 gap-2" aria-label="Steps">
            {STEP_NAMES.map((name, n) => {
              const here = n === step;
              const met = n < own;
              return (
                <li key={name} ref={here ? showStep : undefined} className="flex scroll-mb-28">
                  <button type="button" aria-current={here ? 'step' : undefined} onClick={() => setPicked(n === own ? null : n)} className={`press flex min-h-12 w-full items-center gap-2 rounded-xl px-3 text-left text-subhead font-semibold lg:min-h-14 lg:text-body ${here ? 'bg-tint/15 text-tint-text shadow-[inset_0_0_0_2px_var(--tint)]' : 'bg-cell text-label shadow-[inset_0_0_0_1px_var(--sep)]'}`}>
                    <span className="num grid size-5 shrink-0 place-items-center text-label2">{met ? <Check size={18} weight="bold" className="text-ok" aria-label="Done" /> : n + 1}</span>
                    <span className="min-w-0 leading-tight">{name}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="flex items-center gap-1">
            <Seg
              label="Who judges"
              className="flex-1"
              value={quiet.on ? 'you' : 'mic'}
              onChange={(v) => quiet.set(v === 'you')}
              options={[
                { value: 'mic', label: <><Microphone size={18} weight="fill" aria-hidden />Mic listens</> },
                { value: 'you', label: <><HandTap size={18} weight="bold" aria-hidden />I judge</> },
              ]}
            />
            <InfoTip text="Without the mic you say how it went yourself, and it counts half." />
          </div>
          <button type="button" onClick={() => setLesson(true)} className="press mx-auto flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-callout font-semibold text-tint-text">
            <Ear size={20} weight="bold" aria-hidden />
            What is a 5th?
          </button>
        </>
      }
    />
  );
}
