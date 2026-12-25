/* What this device can do about importing, and which download is for it. */

type System = 'windows' | 'mac' | 'linux';
/** `phone`: a phone or tablet, which sends links to a computer. `other`: a computer the helper isn't made for. */
export type Device = System | 'phone' | 'other';

export function deviceOf({ userAgent, maxTouchPoints }: Pick<Navigator, 'userAgent' | 'maxTouchPoints'>): Device {
  // An iPad says it is a Mac, but no Mac has a touch screen.
  if (/android|iphone|ipad|ipod/i.test(userAgent) || (/macintosh/i.test(userAgent) && maxTouchPoints > 1)) return 'phone';
  if (/cros/i.test(userAgent)) return 'other';
  if (/windows/i.test(userAgent)) return 'windows';
  if (/macintosh/i.test(userAgent)) return 'mac';
  return /linux/i.test(userAgent) ? 'linux' : 'other';
}
export const device = () => deviceOf(navigator);
export const onPhone = () => device() === 'phone';

/** This browser's name as its owner knows it: the helper asks about it by that name. */
export function browserName({ userAgent: ua }: Pick<Navigator, 'userAgent'> = navigator): string {
  if (/edg\//i.test(ua)) return 'Edge';
  if (/opr\//i.test(ua)) return 'Opera';
  if (/firefox\//i.test(ua)) return 'Firefox';
  if (/chrom(e|ium)\//i.test(ua)) return 'Chrome';
  return /safari\//i.test(ua) ? 'Safari' : 'this browser';
}

const VERSION = '0.1.0';
const FROM = `https://github.com/acarsondave/arpely-helper/releases/download/v${VERSION}/Arpely-Helper-${VERSION}`;
type Download = { href: string; label: string; megabytes: number };
const FILES = {
  windows: { href: `${FROM}-windows-x64.exe`, label: 'Windows', megabytes: 279 },
  apple: { href: `${FROM}-mac-arm64.zip`, label: 'Mac with an Apple chip', megabytes: 410 },
  intel: { href: `${FROM}-mac-x64.zip`, label: 'Mac with an Intel chip', megabytes: 447 },
  linux: { href: `${FROM}-linux-x64.AppImage`, label: 'Linux', megabytes: 407 },
} satisfies Record<string, Download>;

type WithHints = Navigator & { userAgentData?: { getHighEntropyValues(of: string[]): Promise<{ architecture?: string }> } };
/** The right file first. On a Mac whose browser doesn't say which chip it has, there are two to pick from. */
export async function downloads(on: Device = device(), nav: WithHints = navigator): Promise<Download[]> {
  if (on === 'windows' || on === 'linux') return [FILES[on]];
  if (on !== 'mac') return [];
  const { architecture } = (await nav.userAgentData?.getHighEntropyValues(['architecture']).catch(() => null)) ?? {};
  return architecture === 'arm' ? [FILES.apple] : architecture === 'x86' ? [FILES.intel] : [FILES.apple, FILES.intel];
}

/** What the computer says about an app that has no paid certificate, and the way past it. */
export const OPENING: Record<System, readonly string[]> = {
  windows: ['Open the file you downloaded.', 'If Windows says it protected your PC, press More info, then Run anyway.', 'Press Finish.'],
  mac: ['Open the download and drag Arpely Helper into Applications.', 'Open it there. If macOS can’t verify it, press Done.', 'In System Settings, Privacy & Security, press Open Anyway.'],
  linux: ['Right-click the file, open Properties, and turn on “Executable as program”.', 'Open it.'],
};
/** Starts the helper when it is installed but closed. */
export const OPEN_HELPER = 'arpely-helper://open';
