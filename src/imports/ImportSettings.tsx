import { useState, type ReactNode } from 'react';
import { Button } from '../ui/Button';
import { ErrLine } from '../ui/ErrLine';
import { Overlay } from '../ui/parts';
import { Switch } from '../ui/Switch';
import { changeSettings, stopYouTube } from './actions';
import { useHelper } from './helper';
import { aiName } from './words';

const Setting = ({ title, note, children }: { title: string; note: string; children?: ReactNode }) => (
  <li className="flex min-h-14 flex-wrap items-center justify-end gap-3 py-2.5">
    <div className="min-w-0 flex-1 basis-32 leading-snug">
      <p className="text-callout font-semibold">{title}</p>
      <p className="text-footnote text-label2">{note}</p>
    </div>
    {children}
  </li>
);

/** What setup chose, changeable when nothing is wrong. All of it is kept by the helper on this computer. */
export function ImportSettings({ open, onClose, onChangeAi }: { open: boolean; onClose: () => void; onChangeAi: () => void }) {
  const { reach, said } = useHelper();
  const [failed, setFailed] = useState(false);
  const away = reach !== 'ready' || !said;
  const settings = said?.state.settings;
  const choice = said?.state.ai.choice;
  const youtube = said?.state.youtube?.browser;
  const change = (told: Promise<unknown>) => {
    setFailed(false);
    told.catch((err: unknown) => {
      console.error('Imports: a setting could not be changed', err);
      setFailed(true);
    });
  };
  return (
    <Overlay open={open} onClose={onClose} title="Import settings" size="sm">
      <div className="px-6 pb-5">
        {(away || failed) && <ErrLine tone="warn" className="mb-2">{away ? 'Arpely Helper is not running, so these can’t be changed now.' : 'The helper did not answer, so that was not changed.'}</ErrLine>}
        <ul className="divide-y divide-sep">
          <Setting title="Your AI" note={choice ? aiName(choice) : 'None chosen yet'}>
            <Button size="desk" kind="tonal" disabled={away} onClick={onChangeAi}>{choice ? 'Change' : 'Choose'}</Button>
          </Setting>
          {youtube && (
            <Setting title="YouTube sign-in" note={`From ${youtube.name}, only when YouTube asks`}>
              <Button size="desk" kind="tonal" disabled={away} onClick={() => change(stopYouTube())}>Stop using</Button>
            </Setting>
          )}
          <Setting title="Start with the computer" note="So a list left halfway goes on by itself">
            <Switch label="Start with the computer" disabled={away} on={!!settings?.startWithComputer} onChange={(on) => change(changeSettings({ startWithComputer: on }))} />
          </Setting>
          <Setting title="Say when a song is ready" note="Even when Arpely is closed">
            <Switch label="Say when a song is ready" disabled={away} on={!!settings?.tellWhenReady} onChange={(on) => change(changeSettings({ tellWhenReady: on }))} />
          </Setting>
          <Setting title="Remove the helper" note="Uninstall Arpely Helper like any other app. Your songs stay in Arpely." />
        </ul>
      </div>
    </Overlay>
  );
}
