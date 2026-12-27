import { libraryOwner } from '../account/deviceOwner';
import { askNow } from './helper';
import type { Ai, AiChoice, HelperState, Job } from './helperTypes';
import { ask, HelperSaid } from './link';

/* What a person can tell the helper to do. Each throws what link.ts throws when it can't be done. */

async function tell<T>(method: string, path: string, body?: unknown): Promise<T> {
  const answer = await ask<T>(method, path, body);
  // Twice: a round already under way may have asked before this was done.
  void askNow().then(askNow);
  return answer;
}
const mine = (more: object = {}) => ({ owner: libraryOwner().me, ...more });

/** From the step that failed, or looks the link up again. */
export const retry = (id: string) => tell('POST', `jobs/${id}/retry`, mine());
export const answerYes = (id: string, question: NonNullable<Job['question']>) => tell('POST', `jobs/${id}/answer`, mine({ question, yes: true }));
export const setHold = (what: 'pause' | 'resume' | 'try-now' | 'go-anyway') => tell('POST', 'hold', { do: what });

export async function aiChoices() {
  const choices = await ask<{ choice: AiChoice; tested: boolean }[] | null>('GET', 'ai/choices');
  if (!Array.isArray(choices)) throw new HelperSaid('broken');
  return choices;
}
export async function chooseAi(choice: AiChoice, key?: string) {
  const ai = await tell<Ai | null>('POST', 'ai', { choice, ...(key ? { key } : {}) });
  if (!ai?.state) throw new HelperSaid('broken');
  return ai;
}
/** Uses the YouTube sign-in of this browser on the computer, or opens YouTube there when nobody is signed in. */
export const pickYouTube = (browser: string) => tell('POST', 'youtube', { do: 'use', browser });
export const stopYouTube = () => tell('POST', 'youtube', { do: 'stop' });
export const tryAi = () => tell('POST', 'ai/try-now');
/** The words for Claude were copied, so the lessons now wait for Claude rather than for the person. */
export const askedClaude = () => tell('POST', 'ai/asked');
export const changeSettings = (change: Partial<HelperState['settings']>) => tell('PATCH', 'settings', change);
