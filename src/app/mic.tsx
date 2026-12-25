import { useEffect, useState } from 'react';
import { Microphone, MicrophoneSlash } from '../ui/icons';
import { audioInput, useInputLevel, useInputState } from '../audio/browser';
import { changesSound } from '../audio/hearing';
import type { InputState } from '../audio/input';
import { getPref, setPref } from '../store/prefs';
import { storageSentence } from '../store/db';
import { Button } from '../ui/Button';
import { LiveMeter, SrLive } from '../ui/feedback';

/** One line per state: what happened, and what fixes it when the fix is the user's. */
export function micSentence(state: InputState): string {
  switch (state.status) {
    case 'prompt':
      return 'Your browser will ask to use the microphone.';
    case 'off':
      return 'Microphone allowed. It starts when a drill listens.';
    case 'starting':
      return 'Starting the microphone…';
    case 'live':
      return `Listening on ${state.device}.`;
    case 'denied':
      return 'Microphone access is blocked. Allow it in your browser’s site settings, then try again.';
    case 'unavailable':
      return 'This browser can’t record audio here. Open Arpely over https in a current browser.';
    case 'no-device':
      return 'No microphone found. Connect one, then try again.';
    case 'busy':
      return 'Another app is using the microphone. Close it, then try again.';
    case 'device-lost':
      return 'The microphone was disconnected.';
    case 'failed':
      return `The microphone couldn’t start: ${state.message}`;
  }
}

/** The nav link's accessible name. It holds the text the link shows, so voice control can find it by that. */
export function micName(state: InputState): string {
  return state.status === 'live' || state.status === 'starting' ? micSentence(state) : `${micShort(state)}. ${micSentence(state)}`;
}

/** Short form for the desktop nav foot. */
export function micShort(state: InputState): string {
  switch (state.status) {
    case 'live':
      return state.device;
    case 'starting':
      return 'Starting…';
    case 'denied':
      return 'Mic blocked';
    case 'no-device':
    case 'device-lost':
      return 'No microphone';
    case 'unavailable':
    case 'busy':
    case 'failed':
      return 'Mic unavailable';
    case 'off':
      return 'Mic ready';
    case 'prompt':
      return 'Mic off';
  }
}

/** The mic is allowed and on, or allowed and ready (off, or starting without a prompt). */
export const micAllowed = (state: InputState) => state.status === 'live' || state.status === 'off' || (state.status === 'starting' && state.allowed);

export function MicIcon({ state, size, granted = false }: { state: InputState; size: number; /** Draw an allowed mic not yet live as live, as the desktop sidebar does. */ granted?: boolean }) {
  if (state.status === 'live' || (granted && micAllowed(state))) return <Microphone size={size} weight="fill" className="shrink-0 text-ok" aria-hidden />;
  if (state.status === 'prompt' || state.status === 'off' || state.status === 'starting') return <Microphone size={size} className="shrink-0" aria-hidden />;
  return <MicrophoneSlash size={size} className="shrink-0 text-bad" aria-hidden />;
}

/** Remembers the chosen input. Read on mount, so starting can stay synchronous inside the tap. */
function useSavedDevice() {
  const [deviceId, setDeviceId] = useState<string | undefined>();
  const [storageNote, setStorageNote] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    getPref('inputDeviceId').then(
      (id) => current && setDeviceId(id),
      (err: unknown) => current && setStorageNote(storageSentence(err)),
    );
    return () => {
      current = false;
    };
  }, []);
  const choose = (id: string) => {
    setDeviceId(id);
    setPref('inputDeviceId', id).then(
      () => setStorageNote(null),
      (err: unknown) => setStorageNote(storageSentence(err)),
    );
  };
  return { deviceId, choose, storageNote };
}

function useInputDevices(live: boolean) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => {
    // Labels are only exposed once permission is granted, so the list is read while live.
    if (!live) return;
    let current = true;
    const read = () =>
      navigator.mediaDevices.enumerateDevices().then(
        (all) => current && setDevices(all.filter((d) => d.kind === 'audioinput' && d.deviceId !== 'default')),
        // Without the list there is simply no picker; the input that is live keeps working.
        () => current && setDevices([]),
      );
    void read();
    navigator.mediaDevices.addEventListener('devicechange', read);
    return () => {
      current = false;
      navigator.mediaDevices.removeEventListener('devicechange', read);
    };
  }, [live]);
  return live ? devices : [];
}

/**
 * The microphone switch with its state, level and (when there is a choice) the input picker.
 * Used by Settings and by the tuner frame.
 */
export function MicControl({ picker = false }: { picker?: boolean }) {
  const state = useInputState();
  const level = useInputLevel();
  const { deviceId, choose, storageNote } = useSavedDevice();
  const live = state.status === 'live';
  const devices = useInputDevices(live && picker);
  const canRetry = state.status !== 'unavailable';

  const switchTo = (id: string) => {
    // Switch first, synchronously in this gesture; saving the choice can wait.
    void audioInput.switchDevice(id);
    choose(id);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex min-h-11 items-center gap-3">
        <MicIcon state={state} size={22} />
        <p className="min-w-0 flex-1 text-subhead leading-snug">{micSentence(state)}</p>
        {live && <LiveMeter level={level} bars={12} height={20} />}
      </div>
      <SrLive>{micSentence(state)}</SrLive>
      {picker && devices.length > 1 && (
        <label className="flex min-h-11 items-center gap-3 text-subhead">
          <span className="text-label2">Input</span>
          <select
            className="min-w-0 flex-1 rounded-xl bg-cell2 px-3 py-2.5 text-subhead text-label"
            value={devices.some((d) => d.deviceId === deviceId) ? deviceId : ''}
            onChange={(e) => switchTo(e.target.value)}
          >
            {!devices.some((d) => d.deviceId === deviceId) && <option value="">Automatic</option>}
            {devices.map((d) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label || 'Microphone'}
              </option>
            ))}
          </select>
        </label>
      )}
      {picker && live && changesSound(audioInput.micInfo()?.settings) && <p className="text-footnote text-label2">This input changes the sound before Arpely hears it. Another mic may work better.</p>}
      {storageNote && <p className="text-footnote text-label2">{storageNote}</p>}
      {live ? (
        <Button kind="tonal" onClick={() => void audioInput.stop()}>
          Turn off microphone
        </Button>
      ) : (
        canRetry && (
          <Button disabled={state.status === 'starting'} onClick={() => void audioInput.start(deviceId)}>
            {state.status === 'prompt' || state.status === 'off' || state.status === 'starting' ? 'Turn on microphone' : 'Try again'}
          </Button>
        )
      )}
    </div>
  );
}
