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

const VERSION = '0.1.1';
const FROM = `https://github.com/acarsondave/arpely-helper/releases/download/v${VERSION}/Arpely-Helper-${VERSION}`;
type Download = { href: string; label: string; megabytes: number };
const FILES = {
  windows: { href: `${FROM}-windows-x64.exe`, label: 'Windows', megabytes: 279 },
  apple: { href: `${FROM}-mac-arm64.zip`, label: 'Mac with an Apple chip', megabytes: 410 },
  intel: { href: `${FROM}-mac-x64.zip`, label: 'Mac with an Intel chip', megabytes: 447 },
  linux: { href: `${FROM}-linux-x64.AppImage`, label: 'Linux', megabytes: 407 },
} satisfies Record<string, Download>;

type Hints = { architecture?: string; platformVersion?: string };
type WithHints = Navigator & { userAgentData?: { getHighEntropyValues(of: (keyof Hints)[]): Promise<Hints> } };
const hint = async (nav: WithHints, of: keyof Hints) => (await nav.userAgentData?.getHighEntropyValues([of]).catch(() => null))?.[of];
/** The right file first. On a Mac whose browser doesn't say which chip it has, there are two to pick from. */
export async function downloads(on: Device = device(), nav: WithHints = navigator): Promise<Download[]> {
  if (on === 'windows' || on === 'linux') return [FILES[on]];
  if (on !== 'mac') return [];
  const architecture = await hint(nav, 'architecture');
  return architecture === 'arm' ? [FILES.apple] : architecture === 'x86' ? [FILES.intel] : [FILES.apple, FILES.intel];
}

/** Up to macOS 14, Control-click opens an app from an unknown maker. A browser that doesn't say which macOS it is on (Firefox) counts as newer: that way works on both. */
export const opensByControlClick = async (nav: WithHints = navigator) => parseInt((await hint(nav, 'platformVersion')) ?? '') < 15;

/** Starts the helper when it is installed but closed. */
export const OPEN_HELPER = 'arpely-helper://open';
