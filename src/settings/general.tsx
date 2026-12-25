/* General: the rows that change in place (coached voice, appearance, install). */
import { useState } from 'react';
import { coachVoice } from '../app/coachVoice';
import { sleepCoach, wakeCoach } from '../audio/coach';
import { VOICES } from '../app/coachVoices';
import { InstallRow } from '../app/installEntry';
import { setTheme, ThemeNotSavedError, THEME_CHOICES, useTheme, type ThemeChoice } from '../app/theme';
import { storageSentence } from '../store/db';
import { pausedLabel, savedMb, useOffline } from '../app/offline';
import { Check, CloudCheck, CloudWarning, DownloadSimple, MoonStars, SpeakerHigh } from '../ui/icons';
import { Seg } from '../ui/Seg';
import { Switch } from '../ui/Switch';
import { Tile } from '../ui/Tile';
import { Group, Row } from './rows';
import { VoiceRow } from './VoiceRow';

/** Coached voice. Practice reads the same pref (default on), so a change here is heard in the next session. */
export function CoachVoiceRow() {
  const on = coachVoice.use();
  const readError = coachVoice.useReadError();
  const [saveNote, setNote] = useState<string | null>(null);
  const note = saveNote ?? (readError ? storageSentence(readError) : null);
  const change = (v: boolean) => {
    if (v) wakeCoach();
    else sleepCoach();
    coachVoice.set(v).then(
      () => setNote(null),
      (err: unknown) => setNote(storageSentence(err)),
    );
  };
  return (
    <>
      <Row icon={<Tile hue="practice"><SpeakerHigh size={19} weight="fill" /></Tile>} title="Coached voice" after={<Switch on={on} label="Coached voice" onChange={change} />} />
      {note && <p role="alert" className="px-4 py-2.5 text-footnote text-bad">{note}</p>}
      {on && VOICES.length > 1 && <VoiceRow />}
    </>
  );
}

const THEME_LABEL: Record<ThemeChoice, string> = { system: 'System', light: 'Light', dark: 'Dark' };

export function AppearanceRow() {
  const theme = useTheme();
  const [note, setNote] = useState<string | null>(null);
  const choose = (choice: ThemeChoice) => {
    try {
      setTheme(choice);
      setNote(null);
    } catch (err) {
      if (!(err instanceof ThemeNotSavedError)) throw err;
      setNote('Applied for now. This browser blocks storage, so it resets when you reload.');
    }
  };
  return (
    <div className="px-4 pt-3 pb-4">
      <div className="mb-3 flex items-center gap-3">
        <Tile hue="ai"><MoonStars size={19} weight="fill" /></Tile>
        <span className="text-body">Appearance</span>
      </div>
      <Seg label="Appearance" tone="neutral" options={THEME_CHOICES.map((c) => ({ value: c, label: THEME_LABEL[c] }))} value={theme} onChange={choose} />
      {note && <p className="mt-3 text-footnote text-label2">{note}</p>}
    </div>
  );
}

export const InstallGroup = () => (
  <Group label="App">
    <div className="flex min-h-13 items-center gap-3 px-4">
      <Tile hue="offline"><DownloadSimple size={19} weight="bold" /></Tile>
      <div className="min-w-0 flex-1">
        <InstallRow />
      </div>
    </div>
    <OfflineRow />
  </Group>
);

/** How much of the app this device keeps for offline. Absent where nothing is saved (no service worker). */
function OfflineRow() {
  const state = useOffline();
  if (state.status === 'off') return null;
  const value =
    state.status === 'ready' ? `${savedMb(state)} MB`
    : state.status === 'full' ? 'Storage full'
    : state.status === 'paused' ? pausedLabel(state.why)
    : 'Saving';
  const after = state.status === 'ready' ? <Check size={20} weight="bold" className="shrink-0 text-ok" role="img" aria-label="ready" /> : state.status === 'full' ? <CloudWarning size={20} className="shrink-0 text-bad" aria-hidden /> : undefined;
  return <Row icon={<Tile hue="offline"><CloudCheck size={19} weight="fill" /></Tile>} title="Available offline" value={value} after={after} />;
}
