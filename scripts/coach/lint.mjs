// Prosody lint for the coach line library. TTS models read text
// literally, so anything that runs a name into an instruction, or a long
// clause with no breath in it, comes out as one breathless phrase:
// "G to C start whenever you're ready" did in every voice.
// Every situation carries a delivery tag: celebrations must
// read as celebrations, so their lines need an exclamation mark. Value lines
// (values.json, one whole sentence per count, tempo, streak or chord pair) go
// through the same checks, and each value must end its own phrase.
// Usage: node scripts/coach/lint.mjs [lines.json]
import { readFileSync } from 'node:fs';
import { expandValues } from './values.mjs';

const file = process.argv[2] ?? new URL('./lines.json', import.meta.url);
const { lines, delivery = {}, deliveries = {}, optional = [] } = JSON.parse(readFileSync(file, 'utf8'));
const valueSpec = JSON.parse(readFileSync(new URL('./values.json', import.meta.url), 'utf8'));

// Longest stretch of words a voice should say without a comma or stop.
const MAX_CLAUSE = 12;
// Words that start an instruction. One of these right after a noun, with no
// stop in between, is that run-on.
const IMPERATIVE = new Set([
  'start', 'play', 'switch', 'strum', 'listen', 'keep', 'try', 'take', 'let',
  'find', 'name', 'follow', 'hold', 'place', 'relax', 'breathe', 'go', 'tap',
  'count', 'walk', 'use', 'trust', 'feel', 'focus', 'check', 'tune', 'pick',
]);
// Words after which an imperative is still inside one natural phrase.
const JOINS = new Set([
  'and', 'then', 'to', 'you', "let's", 'just', 'or', 'can', "can't", 'will',
  'we', "we'll", 'i', "i'll", 'not', "don't", 'please', 'now', 'so', 'should',
  'could', 'would', 'might', 'must', 'gonna', 'until', 'before', 'when', 'if',
  'help', 'helps', 'it', 'they', 'them', 'that', 'as', 'while', 'once', 'never',
  'always', "you'll", "you're", 'again', 'really', 'only', 'also', 'still',
  'go', 'me', 'make', 'today',
  // Before a noun the "imperative" is a noun too: a strum, the pick, in tune.
  'a', 'an', 'the', 'another', 'more', 'great', 'good', 'full', 'quick', 'in',
  'of', 'tuning', 'your', 'one', 'first', 'next', 'last',
]);
// A comma before one of these starts a second clause: a person stops there
// ("Twenty-three changes, you're flying today" came out in one breath).
const SPLICE = new Set([
  "you're", "that's", "it's", "we're", "i'm", "let's", "you've", "there's", "we'll", "i'll",
  "you'll", "that'll", "here's", "we've", "i've",
]);
// "If it feels hard, that's where..." is one sentence: the comma closes a lead-in clause.
const SUBORDINATE = new Set(['if', 'when', 'once', 'because', 'while', 'as', 'after', 'before', 'until', 'since', 'whenever', 'though', 'although']);

const problems = [];
const seen = new Map();
let count = 0;

function check(at, text, { names = false, tag } = {}) {
  count++;
  const flag = (why) => problems.push(`${at}: ${why}\n    ${text}`);
  const norm = text.toLowerCase().replace(/[^a-z' ]/g, '').trim();
  if (seen.has(norm)) flag(`duplicate of ${seen.get(norm)}`);
  seen.set(norm, at);
  if (/\d/.test(text)) flag('digit: write numbers as words, or leave them to the screen');
  if (/[\u2013\u2014]|--| - /.test(text)) flag('dash: models read it inconsistently, use a full stop or comma');
  if (/[&/%#@*()[\]"]/.test(text)) flag('symbol a model may read aloud or skip');
  if (!/[.!?]$/.test(text)) flag('no closing stop: the model may trail off or clip the end');
  if (/\.\.\.|…/.test(text)) flag('ellipsis: pause length varies per model');
  if (tag === 'celebrate' && !text.includes('!')) flag('celebration with no exclamation mark: it will be read flat');
  // Spelled-out forms read stiff, and Ming's normaliser expands contractions on its own.
  // Use "you're", "that's", "let's" wherever a person would say them. A form ending
  // its phrase stays ("Ready when you are."): English can't contract there.
  const stiff = text.match(/(?:\b(you|we|they) are\b|\b(that|it|there|here|what) is\b|\blet us\b|\b(do|does|did|is|are|was|can|could|would|should) not\b|\bcannot\b|\b(I|you|we|they) (will|have|would)\b|\bI am\b)(?![.!?,])/i);
  if (stiff) flag(`"${stiff[0]}": use the contraction a person would say`);
  // A lone capital other than I or A is a chord or note name. Value lines say them on purpose.
  if (!names && /(^|[\s,.!?])(?![IA]\b)[B-HJ-Z]\b/.test(text)) flag('looks like a chord or note name');
  for (const clause of text.split(/[.!?;:]/)) {
    const parts = clause.split(',');
    for (let p = 1; p < parts.length; p++) {
      const before = parts[p - 1].trim().split(/\s+/).filter(Boolean);
      const next = parts[p].trim().split(/\s+/)[0]?.toLowerCase();
      if (before.length >= 3 && SPLICE.has(next) && !SUBORDINATE.has(before[0].toLowerCase())) flag(`", ${next}": two sentences joined by a comma, use a stop`);
    }
  }
  for (const clause of text.split(/[,.!?;:]/)) {
    const words = clause.trim().split(/\s+/).filter(Boolean);
    if (words.length > MAX_CLAUSE) flag(`run-on: ${words.length} words with no comma or stop`);
    for (let w = 1; w < words.length; w++) {
      const word = words[w].toLowerCase();
      const prev = words[w - 1].toLowerCase();
      if (IMPERATIVE.has(word) && !JOINS.has(prev) && /^[a-z']+$/.test(prev)) {
        flag(`"${words[w - 1]} ${words[w]}": an instruction runs on from the words before it`);
      }
    }
  }
}

for (const key of Object.keys(lines)) {
  if (!delivery[key]) problems.push(`${key}: no delivery tag`);
  else if (!deliveries[delivery[key]]) problems.push(`${key}: delivery "${delivery[key]}" is not described in deliveries`);
}
for (const key of [...Object.keys(delivery), ...optional]) if (!lines[key]) problems.push(`${key}: has a delivery tag or is optional, but has no lines`);

for (const [key, list] of Object.entries(lines)) {
  for (const [i, text] of list.entries()) check(`${key}[${i}]`, text, { tag: delivery[key] });
}

// The value must end its own phrase: the slot and at most four words after it ("days in a row") are followed by a stop.
for (const [key, t] of Object.entries(valueSpec.templates)) {
  if (!deliveries[t.delivery]) problems.push(`values ${key}: delivery "${t.delivery}" is not described in deliveries`);
  if (!new RegExp(`\\{${t.value}\\}( [\\w{}']+){0,4}[.!?]`).test(t.text)) {
    problems.push(`values ${key}: {${t.value}} must end its own phrase with a stop\n    ${t.text}`);
  }
}
for (const [id, text, tag] of expandValues()) check(id, text, { names: true, tag });

if (problems.length) {
  console.error(problems.join('\n'));
  console.error(`\n${problems.length} problem(s) in ${count} lines`);
  process.exit(1);
}
console.log(`coach lint ok: ${count} lines (${Object.keys(lines).length} situations plus ${Object.keys(valueSpec.templates).length} value templates)`);
