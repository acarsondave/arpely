// Measures how much each guitar note needs to be heard from a phone, into src/audio/earLift.json. A phone's speaker plays
// almost nothing under 450 Hz, so a low note's overtones are lifted (a high shelf at SHELF_HZ) until they carry it there,
// and then every note is brought to one loudness. Run it again when the recordings change: `node scripts/ear-lift.mjs`.
// Needs ffmpeg. Per guitar and note from LO up: [shelf in dB, gain].
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { zoneFor } from '../src/audio/zone.ts';

const RATE = 48_000;
const LO = 40;
const HI = 84;
const SHELF_HZ = 900;
const PHONE_HZ = 450;
const MAX_SHELF_DB = 14;
/** The overtones carry a note once the phone gives back all but this much of it. */
const LOST_DB = 3;
const TARGET_DB = -23;
const PEAK = 0.85;
const zones = JSON.parse(readFileSync('src/audio/samples/zones.json', 'utf8'));

/** A biquad as Web Audio makes it (RBJ cookbook): `kind` is highpass with a Q, or highshelf with a gain. */
function biquad(x, kind, hz, { q = 1, db = 0 }) {
  const w = (2 * Math.PI * hz) / RATE;
  const cos = Math.cos(w);
  const A = 10 ** (db / 40);
  const alpha = kind === 'highpass' ? Math.sin(w) / (2 * q) : (Math.sin(w) / 2) * Math.SQRT2;
  const s = 2 * Math.sqrt(A) * alpha;
  const [b0, b1, b2, a0, a1, a2] =
    kind === 'highpass'
      ? [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2, 1 + alpha, -2 * cos, 1 - alpha]
      : [A * (A + 1 + (A - 1) * cos + s), -2 * A * (A - 1 + (A + 1) * cos), A * (A + 1 + (A - 1) * cos - s), A + 1 - (A - 1) * cos + s, 2 * (A - 1 - (A + 1) * cos), A + 1 - (A - 1) * cos - s];
  const out = new Float64Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = (b0 * x[i] + b1 * (x[i - 1] ?? 0) + b2 * (x[i - 2] ?? 0) - a1 * (out[i - 1] ?? 0) - a2 * (out[i - 2] ?? 0)) / a0;
  return out;
}
const db = (x) => 10 * Math.log10(x.reduce((sum, v) => sum + v * v, 0) / x.length);
/** What a phone's speaker leaves of it: a fourth-order highpass. */
const phone = (x) => biquad(biquad(x, 'highpass', PHONE_HZ, { q: 0.5412 }), 'highpass', PHONE_HZ, { q: 1.3066 });

const read = (file) => {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  return new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
};

const table = {};
for (const kind of Object.keys(zones)) {
  table[kind] = [];
  for (let midi = LO; midi <= HI; midi++) {
    const { zone, rate } = zoneFor(zones[kind], { midi });
    const file = read(`src/audio/samples/${kind}/${zone.s}-${zone.key}-${zone.layer}.mp3`);
    const note = Float64Array.from({ length: RATE }, (_, i) => {
      const at = Math.floor(i * rate);
      const part = i * rate - at;
      return (file[at] ?? 0) * (1 - part) + (file[at + 1] ?? 0) * part;
    });
    let shelf = 0;
    let lifted = note;
    while (shelf < MAX_SHELF_DB && db(phone(lifted)) < db(lifted) - LOST_DB) lifted = biquad(note, 'highshelf', SHELF_HZ, { db: ++shelf });
    const peak = lifted.reduce((top, v) => Math.max(top, Math.abs(v)), 0);
    const gain = Math.min(10 ** ((TARGET_DB - db(phone(lifted))) / 20), PEAK / peak);
    table[kind].push([shelf, Number(gain.toFixed(2))]);
    if (process.argv.includes('--print')) console.log(kind, midi, `phone ${db(phone(note)).toFixed(1)} of ${db(note).toFixed(1)} dB; shelf ${shelf}, gain ${gain.toFixed(2)}: phone ${(db(phone(lifted)) + 20 * Math.log10(gain)).toFixed(1)}, peak ${(peak * gain).toFixed(2)}`);
  }
}
const rows = Object.entries(table).map(([kind, notes]) => `  "${kind}": ${JSON.stringify(notes)}`);
writeFileSync('src/audio/earLift.json', `{\n  "lo": ${LO},\n  "shelfHz": ${SHELF_HZ},\n${rows.join(',\n')}\n}\n`);
