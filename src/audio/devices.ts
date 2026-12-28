import type { Devices } from './inputEnv';
import type { Permission } from './inputState';
import { FIREFOX, isHandheld } from './micChoice';

/** The browser's microphones (inputEnv.ts). */
export const devices: Devices = {
  async list() {
    if (FIREFOX.test(navigator.userAgent)) return [];
    return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
  },
  onChange(listener) {
    navigator.mediaDevices.addEventListener('devicechange', listener);
    return () => navigator.mediaDevices.removeEventListener('devicechange', listener);
  },
  handheld: typeof navigator !== 'undefined' && isHandheld(navigator),
};

let status: PermissionStatus | null = null;

/** Reads the microphone permission without prompting. `changed` runs when site settings change it, which changes what "Turn on" will do. */
export async function micPermission(changed: () => void): Promise<Permission> {
  try {
    if (!status) {
      status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
      status.addEventListener('change', changed);
    }
    return status.state;
  } catch {
    // Older Safari and Firefox can't query the microphone permission; starting will ask.
    return 'prompt';
  }
}
