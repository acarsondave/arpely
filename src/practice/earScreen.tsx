import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, Check, Info, X } from '../ui/icons';
import { useDesktop, useDeskStep } from '../ui/media';
import { DrillMeter } from './drill';
import { Foot } from './drillFoot';
import type { Words } from './earWords';
import { DeskDrill, Page, RunLog, SideCard, type LogRow } from './frame';

/* The one layout ear training runs in: words over a picture, with the picture on its own side when a phone lies flat. */

/** What to do now, or how it went, with one short line under it. Holds two lines of room, so nothing under it moves. */
function Say({ say, sub, tone, go }: Words) {
  const badge = tone && {
    right: { Icon: Check, look: 'fx-pop bg-ok text-canvas' },
    wrong: { Icon: X, look: 'bg-bad/15 text-bad' },
    nudge: { Icon: go === 'up' ? ArrowUp : go === 'down' ? ArrowDown : Info, look: 'bg-tint/12 text-tint-text' },
  }[tone];
  return (
    <div role="status" data-ear-words className="flex min-h-19 flex-col items-center gap-1 text-center flat-phone:min-h-14 lg:min-h-26 short-desk:min-h-19">
      <p className="flex items-center justify-center gap-2.5 text-title1 leading-tight font-bold tracking-tight text-balance flat-phone:text-title2 lg:text-large">
        {badge && (
          <span key={say} className={`grid size-8 shrink-0 place-items-center rounded-full lg:size-10 ${badge.look}`} aria-hidden>
            <badge.Icon size={20} weight="bold" />
          </span>
        )}
        {say}
      </p>
      {sub && <p className="text-callout text-balance text-label2 lg:text-title3">{sub}</p>}
    </div>
  );
}

type ScreenProps = {
  top: ReactNode;
  acts: ReactNode;
  words: Words;
  picture?: ReactNode;
  /** A tune's tab: under the picture, and beside it on a desktop or a flat phone. */
  tab?: ReactNode;
  /** The answers to pick from, under the picture or in its place. */
  choices?: ReactNode;
  tools?: ReactNode;
  /** The questions so far. */
  trail?: ReactNode;
  /** `on` while the player is listened to, `off` while the app sounds, `none` when nothing listens here, `self` when he judges it himself. */
  ears: 'on' | 'off' | 'none' | 'self';
  trouble?: string | null;
  /** Desktop's side card, and the log beside the stage. */
  score?: ReactNode;
  log?: readonly LogRow[];
};

export function EarScreen({ top, acts, words, picture, tab, choices, tools, trail, ears, trouble, score, log }: ScreenProps) {
  const desk = useDesktop();
  const wide = useDeskStep() >= 2;
  const self = <p className="text-center text-footnote text-label2">No mic, so you judge it yourself</p>;
  const problem = trouble && <p role="alert" className="text-center text-footnote text-bad">{trouble}</p>;
  if (desk) {
    // With no score to keep and nothing listening, the side column would stand empty.
    const side = !!score || ears !== 'none';
    return (
      <Page>
        {top}
        <DeskDrill
          label="Ear training"
          log={wide && log && <RunLog rows={log} />}
          stage={
            <div className="flex w-full max-w-(--ear-stage-desk) flex-col gap-8 short-desk:gap-4">
              <Say {...words} />
              {tab ? <div className="grid grid-cols-2 items-center gap-5">{picture}{tab}</div> : picture}
              {choices}
              {tools}
              {!side && trail && <div className="flex justify-center">{trail}</div>}
              {problem}
            </div>
          }
          side={side && (
            <>
              <SideCard className="flex flex-1 flex-col items-center justify-center gap-6">
                {score}
                {trail}
              </SideCard>
              {ears !== 'none' && <SideCard label="Input level">{ears === 'self' ? self : <div className={ears === 'off' ? 'opacity-40' : ''}><DrillMeter fx="listening" live={ears === 'on'} big /></div>}</SideCard>}
            </>
          )}
        />
        {acts}
      </Page>
    );
  }
  const aside = 'sideways:col-start-1 sideways:row-span-4 sideways:row-start-1';
  return (
    <Page>
      {top}
      <div className={`flex min-h-0 flex-1 flex-col justify-evenly gap-3 py-2 tiny-phone:gap-2 sideways:grid sideways:grid-cols-2 sideways:content-center sideways:items-center sideways:gap-x-6 ${tab ? 'flat-phone:py-0' : ''}`}>
        <div data-ear-part="words" className={`sideways:col-start-2 sideways:row-start-1 ${tab ? 'tiny-phone:*:min-h-14' : ''}`}>
          <Say {...words} />
        </div>
        {picture && <div data-ear-part="picture" className={aside}>{picture}</div>}
        {tab && <div data-ear-part="tab" className="sideways:col-start-2">{tab}</div>}
        {choices && <div data-ear-part="choices" className={picture ? 'sideways:col-start-2' : aside}>{choices}</div>}
        {/* On the smallest phones a tab takes the meter's room. */}
        {ears !== 'none' && <div className={`flex h-6 flex-col justify-center sideways:col-start-2 ${tab ? 'tiny-phone:hidden sideways:flex flat-phone:hidden' : ''}`}>{ears === 'self' ? self : ears === 'on' ? <DrillMeter fx="listening" /> : null}</div>}
        {(problem || trail) && <div className="flex justify-center sideways:col-start-2">{problem || trail}</div>}
      </div>
      {tools ? <Foot above={<div className="mt-1 sideways:mt-0">{tools}</div>}>{acts}</Foot> : acts}
    </Page>
  );
}
