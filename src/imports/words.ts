import type { HelperView } from './helper';
import type { Ai, Job, StepId } from './helperTypes';

/* Every message about trouble, in one place: what happened, what is safe, and the one thing to do next. */

type Refusal = NonNullable<Job['refusal']>;
const REFUSED: Record<Refusal, { title: string; note: string; again?: boolean }> = {
  private: { title: 'This video is private', note: 'Only people its owner invited can watch it. Try another lesson for the song.' },
  gone: { title: 'This video is not on YouTube any more', note: 'Check the link, or try another lesson for the song.' },
  age: { title: 'This video is age-restricted', note: 'It only opens for someone signed in, and importing never uses your YouTube account. Try another lesson for the song.' },
  members: { title: 'This video is for channel members', note: 'Importing only works with lessons anyone can watch. Try another lesson for the song.' },
  live: { title: 'This video is still live', note: 'Try again when the stream has ended.', again: true },
  region: { title: 'This video is blocked in your country', note: 'Try another lesson for the song.' },
  'not-youtube': { title: 'This is not a YouTube video link', note: 'Open the lesson on YouTube, press Share, and copy the link.' },
  'no-lookup': { title: 'YouTube gave no details for this video', note: 'The link is kept. This can last a while, so try again later.', again: true },
};

const ASKED: Record<NonNullable<Job['question']>, { title: string; note: string; yes: string; no: string }> = {
  long: { title: 'This is a long one', note: 'Long videos often hold several songs, and only one comes out. It also uses more of your AI.', yes: 'Import anyway', no: 'Skip' },
  'not-lesson': { title: 'This does not look like a guitar lesson', note: 'No chords were seen on the screen. Going on uses your AI and may find nothing.', yes: 'Go on anyway', no: 'Stop here' },
};

const STEP_NAME: Record<StepId, string> = { fetch: 'Get the video', look: 'Read the screen', listen: 'Listen', read: 'AI reads the lesson', build: 'Put it together' };
/** What a failed step means: what is kept, and what trying again costs. */
const FAILED: Record<StepId, { title: string; kept: string }> = {
  fetch: { title: 'The video would not download', kept: 'Nothing was used from your AI. Trying again starts the download over.' },
  look: { title: 'Reading the screen stopped', kept: 'The video is kept, and nothing was used from your AI.' },
  listen: { title: 'Listening stopped', kept: 'Everything read from the screen is kept. Trying again only listens again.' },
  read: { title: 'The AI gave no usable answer', kept: 'Everything seen and heard is kept. Trying again asks the AI once more.' },
  build: { title: 'The song did not come together', kept: 'The AI’s reading is kept. Trying again repeats only the last step, and uses a little of your AI.' },
};
export const FAILED_TWICE = 'It stopped at the same place again, so trying again is unlikely to help. Another lesson for the song often works.';

const AI_NAME: Record<NonNullable<Ai['choice']>, string> = { chatgpt: 'ChatGPT', claude: 'Claude', gemini: 'Gemini', 'openai-key': 'OpenAI', 'anthropic-key': 'Anthropic' };

/* A newer helper may say something this version has no words for. */
const from = <T>(words: Record<string, T>, code: string | null): T | undefined => (code !== null && Object.hasOwn(words, code) ? words[code] : undefined);
export const aiName = (choice: string | null) => from(AI_NAME, choice) ?? 'The AI';
export const refusalOf = (code: string | null) => from(REFUSED, code) ?? { title: 'This video can’t be imported', note: 'The helper’s reason is new to this version of Arpely. Reload Arpely to read it, or try another lesson.', again: true };
/** Null for one that can't be shown: nobody should say yes to that. */
export const questionOf = (code: string | null) => from(ASKED, code) ?? null;
export const failureOf = (code: string | null) => from(FAILED, code) ?? { title: 'The import stopped', kept: 'Trying again goes on from the last finished step.' };
export const stepName = (code: string | null) => from(STEP_NAME, code) ?? 'Another step';

export const ASK_CLAUDE = 'Read my Arpely lessons.';

/** What can't go on right now: every step, the steps that need the internet, only downloads, or the AI's steps. */
export type Held = 'all' | 'net' | 'fetch' | 'ai' | null;
export function heldBy({ reach, said }: HelperView): Held {
  if (reach !== 'ready') return reach === 'unknown' ? null : 'all';
  if (!said) return null;
  const { hold, ai } = said.state;
  if (hold) return hold.why === 'offline' ? 'net' : hold.why === 'youtube' ? 'fetch' : 'all';
  return ['limit', 'signin', 'key', 'down'].includes(ai.state) ? 'ai' : null;
}
export function stepHeld(held: Held, step: StepId): boolean {
  if (step === 'fetch') return held === 'all' || held === 'net' || held === 'fetch';
  if (step === 'read' || step === 'build') return held === 'all' || held === 'net' || held === 'ai';
  return held === 'all';
}

export type Fix = 'open' | 'get' | 'check' | 'connect' | 'reload' | 'try-now' | 'go-anyway' | 'resume' | 'ai-try' | 'ai-change' | 'ai-signin';
export type Trouble = { text: string; tip?: string; action?: { label: string; fix: Fix }; tone: 'bad' | 'warn' | 'calm'; /** 0 to 1, when it is something being counted. */ done?: number };

/** A time as its owner would say it: the day only when it isn't today. */
function sayWhen(at: number, now = Date.now()): string {
  const [then, today] = [new Date(at), new Date(now)];
  const time = then.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return then.toDateString() === today.toDateString() ? time : `${then.toLocaleDateString([], { weekday: 'long' })} at ${time}`;
}
const MB = 1_000_000;

/** The one thing stopping everything, or null. The first that applies: fixing it comes before the ones below it. */
export function troubleOf({ reach, said, pairing }: HelperView, /** Opening the helper was tried, and nothing came. */ missing: boolean): Trouble | null {
  if (reach === 'blocked') return { text: 'The browser is not letting Arpely reach the helper.', action: { label: 'Check again', fix: 'check' }, tone: 'warn', tip: 'Open the menu left of the web address and allow “Apps on this device”.' };
  if (reach === 'unsupported') return { text: 'Safari does not let Arpely reach the helper. Open Arpely in Chrome, Edge or Firefox.', tone: 'warn' };
  if (reach === 'unpaired') {
    if (pairing === 'waiting') return { text: 'Allow Arpely in the helper’s window.', tone: 'calm' };
    const said = { refused: 'The helper was told not to let this browser in.', busy: 'The helper is still asking about another browser. Answer that first.', expired: 'Nobody answered in the helper’s window.', failed: 'The helper’s answer made no sense. Close it and open it again first.' }[pairing as string];
    return { text: said ?? 'This browser is not connected to Arpely Helper yet.', action: { label: said ? 'Ask again' : 'Connect', fix: 'connect' }, tone: 'warn', tip: 'Each browser is connected once. The helper asks you to allow it.' };
  }
  if (reach === 'absent' && missing) return { text: 'Arpely Helper did not open. It may have been removed.', action: { label: 'Get it again', fix: 'get' }, tone: 'warn', tip: 'Your list and songs are kept in Arpely. Lessons that were halfway start over.' };
  if (reach === 'absent') return { text: 'Arpely Helper is not running. Your list is safe.', action: { label: 'Open helper', fix: 'open' }, tone: 'warn', tip: 'It runs on this computer and does the listening. It carries on from the last finished step.' };
  if (reach === 'old') return { text: 'Arpely Helper needs an update.', action: { label: 'Get the new one', fix: 'get' }, tone: 'warn', tip: 'Lessons in the list wait, and carry on after.' };
  if (reach === 'ahead') return { text: 'Arpely needs a reload to match the helper.', action: { label: 'Reload', fix: 'reload' }, tone: 'warn' };
  if (reach !== 'ready' || !said) return null;

  const { parts, hold, ai } = said.state;
  if (said.unsaved) return { text: said.unsaved === 'quota' ? 'This browser has no room left for songs.' : 'This browser could not save what the helper finished.', tone: 'bad', tip: 'Nothing is lost: the helper keeps finished lessons and hands them over as soon as it works again. Deleting old recordings in Arpely makes room.' };
  if (hold?.why === 'offline') return { text: 'No internet. What is already downloaded goes on. The rest starts again by itself.', tone: 'warn' };
  if (hold?.why === 'disk') return { text: 'This computer is nearly full. Importing needs 1 GB free.', action: { label: 'Check again', fix: 'check' }, tone: 'bad', tip: 'Each video is deleted as soon as its song is ready.' };
  if (parts) return { text: `Getting what it needs to listen: ${Math.round(parts.done / MB)} of ${Math.round(parts.total / MB)} MB. This happens once.`, tone: 'calm', done: parts.done / Math.max(1, parts.total) };
  if (hold?.why === 'battery') return { text: 'Waiting for the charger. The battery is low.', action: { label: 'Go on anyway', fix: 'go-anyway' }, tone: 'warn' };
  if (hold?.why === 'paused') return { text: 'Paused. Finished steps are kept.', action: { label: 'Resume', fix: 'resume' }, tone: 'calm' };
  if (hold?.why === 'youtube') return { text: 'YouTube is refusing downloads right now. Nothing is wrong with your lessons.', action: { label: 'Try now', fix: 'try-now' }, tone: 'warn', tip: `${hold.tryAt ? `Tried again by itself at ${sayWhen(hold.tryAt)}.` : 'It is tried again by itself.'} What is already downloaded goes on.` };

  if (ai.state === 'none') return { text: 'No AI is connected yet, so your lessons wait.', action: { label: 'Choose one', fix: 'ai-change' }, tone: 'warn' };
  const name = aiName(ai.choice);
  if (ai.state === 'limit') return { text: `${name} is at its limit${ai.until ? ` until ${sayWhen(ai.until)}` : ''}. Everything but the AI part goes on.`, action: { label: 'Use another AI', fix: 'ai-change' }, tone: 'warn', ...(ai.until ? {} : { tip: 'It is tried again every 30 minutes.' }) };
  if (ai.state === 'signin') return { text: `You are not signed in to ${name}.`, action: { label: 'Sign in', fix: 'ai-signin' }, tone: 'bad', tip: 'Lessons keep everything already done and carry on when you are back.' };
  if (ai.state === 'key') return { text: `Your ${name} key was refused.`, action: { label: 'Change key', fix: 'ai-change' }, tone: 'bad' };
  if (ai.state === 'down') return { text: `${name} is not answering. Trying again every few minutes.`, action: { label: 'Try now', fix: 'ai-try' }, tone: 'warn' };
  return null;
}
