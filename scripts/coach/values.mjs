// Expands scripts/coach/values.json into whole spoken sentences, one per value.
// Never splice a number or name clip into a sentence clip. Each value
// gets its own recording of the full line, with the value ending its own phrase.
// Usage: node scripts/coach/values.mjs            -> prints a count per template
//        node scripts/coach/values.mjs --json     -> prints { "<template>-<key>": text }
import { readFileSync } from 'node:fs';

const spec = JSON.parse(readFileSync(new URL('./values.json', import.meta.url), 'utf8'));

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** Spoken English for 0-999, hyphenated the way people write it ("twenty-three", "one hundred and four"). */
export function numberWords(n) {
  if (!Number.isInteger(n) || n < 0 || n > 999) throw new Error(`numberWords: ${n} out of range`);
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : '');
  const rest = n % 100;
  return `${ONES[Math.floor(n / 100)]} hundred${rest ? ` and ${numberWords(rest)}` : ''}`;
}

/** "Am" -> "A minor", "C#maj7" -> "C sharp major seven". Letters stay capitals so voices say the name. */
export function chordWords(chord) {
  const m = /^([A-G])([#b]?)(.*)$/.exec(chord);
  if (!m) throw new Error(`chordWords: ${chord}`);
  const [, root, acc, quality] = m;
  const q = spec.spoken.quality[quality];
  if (q === undefined) throw new Error(`chordWords: no spoken form for quality "${quality}" in ${chord}`);
  return [root, acc && spec.spoken.accidental[acc], q].filter(Boolean).join(' ');
}

function values(name) {
  const r = spec.ranges[name];
  if (r.list) return r.list;
  if (r.pairsOf) {
    const list = values(r.pairsOf);
    return list.flatMap((a) => list.filter((b) => b !== a).map((b) => [a, b]));
  }
  const out = [];
  for (let v = r.from; v <= r.to; v += r.step ?? 1) out.push(v);
  return out;
}

const capitalise = (text) => text.replace(/(^|[.!?]\s+)([a-z])/g, (_, gap, c) => gap + c.toUpperCase());

/** Every value line as [id, text, delivery]. Ids are `<template>-<value>`, e.g. best_count-23, changes_pair-G-C. */
export function expandValues() {
  const out = [];
  for (const [key, t] of Object.entries(spec.templates)) {
    for (const v of values(t.value)) {
      let text = t.text;
      let id;
      if (t.value === 'pair') {
        text = text.replace('{pair}', `${chordWords(v[0])} to ${chordWords(v[1])}`);
        id = v.join('-');
      } else if (t.value === 'chord') {
        text = text.replace('{chord}', chordWords(v));
        id = v;
      } else {
        text = text.replace(`{${t.value}}`, numberWords(v)).replace('{changes}', v === 1 ? 'change' : 'changes');
        id = String(v);
      }
      if (/[{}]/.test(text)) throw new Error(`${key}: unfilled slot in "${text}"`);
      out.push([`${key}-${id}`, capitalise(text), t.delivery]);
    }
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rows = expandValues();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(Object.fromEntries(rows.map(([id, text, delivery]) => [id, { text, delivery }])), null, 2));
  } else {
    const per = {};
    for (const [id] of rows) per[id.split('-')[0]] = (per[id.split('-')[0]] ?? 0) + 1;
    console.log(per, `total ${rows.length}`);
  }
}
