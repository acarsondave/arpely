/** Where a pasted routine's JSON goes wrong: the result of reading it, and the line numbers its errors point at. */
import type { Task } from './model';

export type ImportResult =
  | { ok: true; name: string | null; chords: string[] | null; tasks: Task[] }
  /** `line` is null when the browser's JSON error names no position (Safari), rather than a guess. */
  | { ok: false; line: number | null; message: string };

/** The 1-based line holding character `pos` of `text`. */
export const lineAt = (text: string, pos: number) => text.slice(0, Math.max(0, pos)).split('\n').length;

/** Where each element of the top-level `tasks` array (or of a bare array) starts, as a line number. */
export function taskLines(text: string): number[] {
  const lines: number[] = [];
  let depth = 0;
  let inString = false;
  let tasksDepth = -1;
  let lastKey = '';
  let keyStart = -1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (c === '\\') i++;
      else if (c === '"') {
        inString = false;
        lastKey = text.slice(keyStart + 1, i);
      }
      continue;
    }
    if (c === '"') {
      inString = true;
      keyStart = i;
    } else if (c === '[' || c === '{') {
      if (c === '[' && ((depth === 1 && lastKey === 'tasks') || (depth === 0 && tasksDepth === -1))) tasksDepth = depth + 1;
      else if (c === '{' && depth === tasksDepth) lines.push(lineAt(text, i));
      depth++;
    } else if (c === ']' || c === '}') depth--;
  }
  return lines;
}
