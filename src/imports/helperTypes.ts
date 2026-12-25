/* What the helper says about itself and its lessons: the program on the learner's computer that reads them. */

type Refusal = 'private' | 'gone' | 'age' | 'members' | 'live' | 'region' | 'not-youtube' | 'no-lookup';
export type StepId = 'fetch' | 'look' | 'listen' | 'read' | 'build';
type Step = { id: StepId; state: 'next' | 'now' | 'done' | 'failed'; done?: number; of?: number; part?: string };
export type Job = {
  id: string;
  link: string;
  video: { id: string; title: string; by: string; seconds: number | null } | null;
  state: 'looking' | 'refused' | 'ask' | 'queued' | 'running' | 'waiting' | 'failed' | 'nothing' | 'ready';
  refusal: Refusal | null;
  question: 'long' | 'not-lesson' | null;
  failed: StepId | null;
  tries: number;
  again: boolean;
  workedSeconds: number;
  steps: Step[];
  found: { chords?: string[]; capo?: number };
};
export type AiChoice = 'chatgpt' | 'claude' | 'gemini' | 'openai-key' | 'anthropic-key';
export type Ai = { choice: AiChoice | null; state: 'none' | 'ready' | 'limit' | 'signin' | 'key' | 'down' | 'ask' | 'asked'; until: number | null };
export type HelperState = {
  rev: number;
  hold: { why: 'offline' | 'disk' | 'battery' | 'paused' | 'youtube'; tryAt: number | null } | null;
  parts: { done: number; total: number } | null;
  ai: Ai;
  last: { minutes: number; videoSeconds: number } | null;
  settings: { startWithComputer: boolean; tellWhenReady: boolean };
  busyForOther: boolean;
  jobs: Job[];
};
export type Hello = { app: string; version: string; api: number; needsApi: number; computer: { id: string; name: string }; paired: boolean };
