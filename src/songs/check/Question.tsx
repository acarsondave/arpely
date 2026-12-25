import { useState, type ReactNode } from 'react';
import { Button } from '../../ui/Button';
import { Kbd } from '../../ui/Kbd';
import { useDesktop } from '../../ui/media';
import { Nearby } from './Chart';
import { keepOrder, fillStrum, settle, type Strum } from './edits';
import { CapoEditor, SpeedEditor, type EditorProps } from './Editors';
import { OrderEditor } from './SongEditors';
import { whereOf, type Answer, type Stop } from './stops';
import { HearStrum, StrumPicker } from './StrumEditor';

/** The way on stays in reach however long the question is. */
export const Confirm = ({ children }: { children: ReactNode }) => <div className="sticky bottom-0 z-10 -mx-4 mt-3 -mb-4 rounded-b-panel border-t border-sep/60 bg-cell px-4 pt-3 pb-4">{children}</div>;

const WHOLE = 'The whole song';

/** Picking a strum must not end the question: it is tried and heard first, and only `Use this strum` keeps it. */
function MissingStrum({ stop, song, edit }: EditorProps & { stop: Stop }) {
  const [tried, setTried] = useState<Strum | null>(null);
  const offers = (stop.doubt.options ?? []).flatMap((o) => o.slots ?? []);
  return (
    <>
      <StrumPicker song={song} now={tried} offers={offers} onPick={setTried} />
      <Confirm>
        <Button className="w-full" disabled={!tried || !/[DUX]/.test(tried.slots)} onClick={() => tried && edit((l) => fillStrum(l, stop.doubt, tried))}>Use this strum</Button>
      </Confirm>
    </>
  );
}

/** One question. `tune` changes the song under it without answering, as when a speed is tapped out; `edit` answers. */
export function Question({ stop, song, edit, tune, onOther }: EditorProps & { stop: Stop; tune: EditorProps['edit']; /** Opens the full editor for what the question is about. */ onOther: () => void }) {
  const desk = useDesktop();
  const [asked] = useState(song.bpm);
  const answer = ({ label, edit: to }: Answer, lead = false) => (
    <Button key={label} data-lead={lead || undefined} className="w-full" kind={lead ? 'primary' : 'tonal'} onClick={() => edit(to)}>
      {label}
      {lead && desk && <Kbd onTint>↵</Kbd>}
    </Button>
  );
  const head = (title: string, where: string, why: string) => (
    <>
      <h2 className="text-title3 font-semibold outline-none" tabIndex={-1} data-card-title>{title}</h2>
      <p className="mt-0.5 text-footnote font-medium text-label2">{where}</p>
      <p className="mt-1.5 mb-3 text-callout leading-snug">{why}</p>
    </>
  );
  if (stop.kind === 'chord') {
    const n = stop.chords.length;
    return (
      <>
        {head(stop.ask, stop.where, n > 1 ? `${stop.why} One answer settles ${n === 2 ? 'both' : `all ${n}`}.` : stop.why)}
        {!desk && <Nearby song={song} picked={stop.chords} />}
        <div className="grid gap-2">
          {!stop.even && answer(stop.keep, true)}
          <div className="grid grid-cols-2 gap-2 empty:hidden [&>:last-child:nth-child(odd)]:col-span-2">
            {stop.even && answer(stop.keep)}
            {stop.others.map((o) => answer(stop.even ? { ...o, label: `${o.label} is right` } : o))}
          </div>
          <Button className="w-full" kind="line" onClick={onOther}>Something else</Button>
        </div>
      </>
    );
  }
  if (stop.kind === 'speed' || stop.kind === 'capo') {
    return (
      <>
        {head(stop.ask, WHOLE, stop.kind === 'speed' && song.bpm !== asked ? 'This is what you set. Play along with the lesson to be sure.' : stop.why)}
        <div className="grid gap-2">
          {stop.keep && answer(stop.keep, true)}
          {stop.others.map((o) => answer(o))}
        </div>
        <div className="mt-2">{stop.kind === 'speed' ? <SpeedEditor song={song} edit={tune} /> : <CapoEditor song={song} edit={tune} />}</div>
      </>
    );
  }
  if (stop.kind === 'strum') {
    return (
      <>
        {head('How do you strum it?', WHOLE, stop.doubt.options?.length ? 'The lesson never shows a strum. The first ones come closest to what it sounds like.' : 'The lesson never shows a strum.')}
        <MissingStrum stop={stop} song={song} edit={edit} />
      </>
    );
  }
  if (stop.kind === 'hear') {
    const timing = stop.doubt.part === 'timing';
    return (
      <>
        {head('Does this strum sound right?', WHOLE, timing ? 'The strokes come from the lesson. Where they fall in the bar is a guess.' : 'This was heard, not shown, so it can be off.')}
        <HearStrum song={song} id={stop.doubt.strum} />
        <div className="grid grid-cols-2 gap-2">
          {answer({ label: 'It sounds right', edit: (l) => settle(l, stop.id) }, true)}
          {/* A strum no part plays has nothing to be changed in. */}
          {song.sections.some((p) => p.strum === stop.doubt.strum) && <Button className="w-full" kind="tonal" onClick={onOther}>Change it</Button>}
        </div>
      </>
    );
  }
  if (stop.kind === 'order') {
    return (
      <>
        {head('What order do the parts go in?', WHOLE, 'The lesson doesn’t give the whole order. Put the parts in the order they are played, and repeat any that come back.')}
        <OrderEditor song={song} edit={tune} />
        <Confirm>{answer({ label: 'This order is right', edit: keepOrder }, true)}</Confirm>
      </>
    );
  }
  return (
    <>
      {head('One more thing to look at', stop.doubt.chords?.length ? whereOf(song, stop.doubt.chords) : 'The lesson leaves this open', stop.doubt.said)}
      <p className="mb-4 text-subhead leading-snug text-label2">Anything in the chart opens to be changed.</p>
      {answer({ label: 'I have looked', edit: (l) => settle(l, stop.id) }, true)}
    </>
  );
}
