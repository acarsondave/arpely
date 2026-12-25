/** Chrome's stand-ins for whichever microphone is the system's choice. */
export const isAlias = (m: { deviceId?: string }) => m.deviceId === 'default' || m.deviceId === 'communications';

/**
 * What the screen calls an open microphone. Chrome names a stand-in "Default - AirPods (Bluetooth)", with "Default" in
 * the browser's language, so the id says there is a prefix to drop, not the word.
 */
export function trackName(track: MediaStreamTrack | undefined): string {
  const label = track?.label || 'Microphone';
  return isAlias({ deviceId: track?.getSettings?.().deviceId }) ? label.replace(/^.*? - (?=.)/, '') : label;
}
