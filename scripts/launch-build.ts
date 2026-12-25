import { EFFECTIVE } from '../src/settings/legalDate.ts';

/** What stops a launch build (ARPELY_PUBLIC=1, docs/SEO.md), or null. Each of these builds fine and fails in front of people. */
export function launchBlocker(env: Record<string, unknown>, effective: string | null = EFFECTIVE): string | null {
  const missing = ['API_KEY', 'AUTH_DOMAIN', 'PROJECT_ID', 'APP_ID'].map((k) => `VITE_FIREBASE_${k}`).filter((k) => !env[k]);
  if (missing.length) return `no ${missing.join(', ')}, so nobody could sign in`;
  const emulators = Object.keys(env).filter((k) => k.startsWith('VITE_') && k.endsWith('_EMULATOR') && env[k]);
  if (emulators.length) return `${emulators.join(', ')} is set, so sign-in would go to a test server`;
  return effective ? null : 'privacy and terms have no date; set EFFECTIVE in src/settings/legalDate.ts to the launch date';
}
