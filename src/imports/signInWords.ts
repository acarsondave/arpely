import type { HelperView } from './helper';
import type { YouTube, YouTubeBrowser } from './helperTypes';
import { sayWhen } from './words';

/* What Arpely says when lessons wait for a YouTube sign-in. Every state has a sentence and something to press. */

export type SignInFix = { label: string; do: 'use' | 'stop' | 'try-now' | 'get-firefox'; browser?: string };
/** `tip` holds what someone may want to know before they say yes. The first button is the one to press. */
type SignInWords = { title: string; text: string; tip?: string; buttons: SignInFix[] };

const RISK = 'YouTube can restrict an account used for downloads.';
const GET_FIREFOX: SignInFix = { label: 'Get Firefox', do: 'get-firefox' };

/** What to say when lessons wait for a YouTube sign-in, or null when they don't, or something else comes first. `here`: the browser Arpely is open in. */
export function signInWords({ reach, said }: HelperView, here: string): SignInWords | null {
  const state = said?.state;
  const youtube = state?.youtube;
  if (reach !== 'ready' || !youtube?.need || said?.unsaved || state?.parts || (state?.hold && state.hold.why !== 'youtube')) return null;
  const { browser, browsers } = youtube;
  const again = state?.hold?.tryAt ? sayWhen(state.hold.tryAt).replace(/^(?=\d)/, 'at ').replace(/^(?=\D)(?!at )/, 'on ').replaceAll(' ', '\u00a0') : 'by themselves';
  const name = browser?.name ?? 'the browser';
  const usable = browsers.filter((b) => b.can);
  if (youtube.state === 'ask') return askWords(youtube, usable, here, again);
  if (youtube.state === 'waiting')
    return { title: `Sign in to YouTube in ${name}`, text: browsers.some((b) => b.id === browser?.id && b.asks) ? 'Then your computer asks for its password, and your lessons go on.' : 'Your lessons go on by themselves after that.', tip: `Already signed in there? Sign out of YouTube and in again. Closing ${name} once can also help Arpely see it.`, buttons: [{ label: `Open ${name}`, do: 'use', browser: browser?.id }, { label: 'Cancel', do: 'stop' }] };
  if (youtube.state === 'reading') return { title: 'Your computer is asking you', text: `Type your computer’s password there and choose Allow, so Arpely can use ${name}.`, buttons: [{ label: 'Cancel', do: 'stop' }] };
  if (youtube.state === 'refused')
    return { title: 'YouTube still says no', text: `Your sign-in did not help. Lessons are tried again ${again}.`, buttons: [{ label: 'Try now', do: 'try-now' }, { label: 'Stop using my sign-in', do: 'stop' }] };
  if (youtube.state === 'locked') {
    const cancel: SignInFix = { label: 'Cancel', do: 'stop' };
    const others = usable.filter((b) => b.id !== browser?.id && !b.asks).slice(0, 1).map((b) => ({ label: `Use ${b.name} sign-in`, do: 'use' as const, browser: b.id }));
    if (browser?.id === 'firefox') return { title: 'Firefox did not share its sign-in', text: 'Close Firefox, then try again.', buttons: [{ label: 'Try again', do: 'use', browser: browser.id }, ...others, cancel] };
    const retry = browser && browsers.some((b) => b.id === browser.id && b.asks) ? [{ label: 'Ask again', do: 'use' as const, browser: browser.id }] : [];
    return { title: `${name} did not share its sign-in`, text: others.length ? 'Another browser can do it.' : 'Firefox can. Get it, then sign in to YouTube there.', buttons: [...(others.length ? others : [GET_FIREFOX]), ...retry, cancel] };
  }
  return null;
}

function askWords({ browsers }: YouTube, usable: YouTubeBrowser[], here: string, again: string): SignInWords {
  const title = 'YouTube wants you signed in';
  const tip = `Arpely Helper uses the YouTube sign-in your browser already has, only when YouTube asks for one. It never sees your password, and the sign-in stays on this computer. You can stop it in Import settings. Or just wait: lessons are tried again ${again}.`;
  if (!usable.length) {
    const kept = browsers[0]?.name;
    return { title, text: `${kept ? `${kept} can’t share its sign-in, but Firefox can` : 'Firefox can share its sign-in'}. ${RISK}`, tip, buttons: [GET_FIREFOX] };
  }
  const easiest = (from: YouTubeBrowser[]) => [...from].sort((a, b) => Number(a.asks) - Number(b.asks) || Number(b.name === here) - Number(a.name === here));
  const signedIn = easiest(usable.filter((b) => b.signedIn));
  // The two likeliest: a longer row of browsers is a puzzle, and one is all it takes.
  const offered = (signedIn.length ? signedIn : easiest(usable)).slice(0, 2);
  const asking = offered.find((b) => b.asks);
  const password = asking ? `${asking.name} needs your computer’s password first. ` : '';
  return { title, text: password + RISK, tip, buttons: offered.map((b) => ({ label: signedIn.length ? `Use ${b.name} sign-in` : `Sign in with ${b.name}`, do: 'use', browser: b.id })) };
}
