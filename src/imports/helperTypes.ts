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
export type YouTubeBrowser = { id: string; name: string; /** The helper can read its sign-in. */ can: boolean; /** The computer asks for a password first. */ asks: boolean; signedIn: boolean };
/** The YouTube sign-in the helper may use. `need`: YouTube wants one now, and lessons wait for it. */
export type YouTube = {
  need: boolean;
  state: 'looking' | 'ask' | 'waiting' | 'reading' | 'locked' | 'refused' | 'ready';
  browser: { id: string; name: string } | null;
  browsers: YouTubeBrowser[];
};
export type HelperState = {
  rev: number;
  hold: { why: 'offline' | 'disk' | 'battery' | 'paused' | 'youtube'; tryAt: number | null } | null;
  parts: { done: number; total: number } | null;
  ai: Ai;
  last: { minutes: number; videoSeconds: number } | null;
  settings: { startWithComputer: boolean; tellWhenReady: boolean };
  busyForOther: boolean;
  /** Null when YouTube wants none and none is in use. Helpers before 0.1.3 don't say. */
  youtube?: YouTube | null;
  jobs: Job[];
};
export type Hello = { app: string; version: string; api: number; needsApi: number; computer: { id: string; name: string }; paired: boolean };
