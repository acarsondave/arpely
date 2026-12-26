import { ChatGpt, Claude, Gemini, Key } from '../ui/aiIcons';
import type { Icon } from '../ui/icons';
import type { AiChoice } from './helperTypes';

export type Pick = 'chatgpt' | 'claude' | 'key' | 'gemini';
/** `cost` is seen before anything is chosen; `then` is what else to know about the one that is. */
export const AI: readonly { id: Pick; name: string; icon: Icon; cost: string; then?: string; needs: readonly AiChoice[] }[] = [
  { id: 'gemini', name: 'Gemini', icon: Gemini, cost: 'Free', then: 'Google may use what it gets to improve its products.', needs: ['gemini'] },
  { id: 'chatgpt', name: 'ChatGPT', icon: ChatGpt, cost: 'Paid plan', then: 'Counts towards your plan’s limits.', needs: ['chatgpt'] },
  { id: 'claude', name: 'Claude', icon: Claude, cost: 'Paid plan, desktop app', then: 'You tell Claude when to read.', needs: ['claude'] },
  { id: 'key', name: 'OpenAI or Anthropic key', icon: Key, cost: 'A few cents a lesson', needs: ['openai-key', 'anthropic-key'] },
];
/** Not yet tried with the company's own service. Said once when that is all of them. */
export const BETA = 'shrink-0 rounded-full bg-tint-bg px-2 py-0.5 text-caption font-semibold text-tint-text';
/** Anthropic's keys say whose they are, so nobody has to. */
export const choiceOf = (pick: Pick, key: string): AiChoice => (pick !== 'key' ? pick : key.startsWith('sk-ant-') ? 'anthropic-key' : 'openai-key');
