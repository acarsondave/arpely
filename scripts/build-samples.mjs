// Builds the guitar samples every drill plays through from their CC0 sources, pinned by commit:
// trims each note to its attack, fades its tail, levels it, measures its tuning with ear-engine and encodes
// Opus (WebM) plus an MP3 fallback into src/audio/samples/. Writes zones.json, which src/audio/guitar.ts
// reads, and fails unless every source file and every levelled note matches the hashes pinned in sample-pins.json
// (docs/ASSETS.md records the source ones). Needs ffmpeg with libopus and libmp3lame (FFMPEG=path).
//   node scripts/build-samples.mjs            build and check against the pins
//   node scripts/build-samples.mjs --update   rewrite the pins after a deliberate source or encoder change
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { YinPitchTracker } from 'ear-engine';

const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
const RATE = 44100;
const CACHE = 'node_modules/.cache/arpely-samples';
const OUT = 'src/audio/samples';

const NAMES = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B'];
const nameOf = (key) => `${NAMES[key % 12]}${Math.floor(key / 12) - 1}`;
const META = 'https://raw.githubusercontent.com/facebookincubator/Meta-open-sound/a35af6ccc89efbb119778d41d12db03ecafb3889/systems/instruments/';
/** Tab order (0 = high e): the open string's key and the set's name for it. */
const STRINGS = [[64, 'HighE'], [59, 'B'], [55, 'G'], [50, 'D'], [45, 'A'], [40, 'LowE']];
/** The frets recorded on each string: every third, so a note is never bent more than one fret up to the 13th. */
const FRETS = { 0: [0, 3, 6, 9, 12, 15, 19], 1: [0, 3, 6, 9, 12, 15] };
/** One string-by-string set: two strengths of pick stroke, medium (0) and hard (1). */
const strings = (file, layers) => STRINGS.flatMap(([open, name], s) =>
  (FRETS[s] ?? [0, 3, 6, 9, 12]).flatMap((f) => layers.map((layer, i) => ({ s, key: open + f, layer: i, file: `${file}_String${name}_${layer}_${nameOf(open + f)}_01.ogg` }))));

const FSBS = { C2: [5, 36], E2: [5, 40], F2: [5, 41], A2: [4, 45], C3: [4, 48], D3: [3, 50], E3: [3, 52], G3: [2, 55], B3: [1, 59], 'C#4': [1, 61], E4: [0, 64], G4: [0, 67], B4: [0, 71], D5: [0, 74], F5: [0, 77], 'G#5': [0, 80], 'C#6': [0, 85] };

const SOURCES = {
  acoustic: {
    name: 'Meta Steel Guitar, Meta-open-sound (CC0)',
    base: `${META}meta-steel-guitar/ogg/`,
    notes: strings('INSGuitarSteel', ['Vel02', 'Vel03']),
  },
  nylon: {
    name: 'Meta Nylon Guitar, Meta-open-sound (CC0)',
    base: `${META}meta-nylon-guitar/ogg/`,
    notes: strings('INSGuitarNylon', ['Vel02Pick', 'Vel03Pick']),
  },
  electric: {
    name: 'FreePats Electric Guitar FSBS (clean), bridge (CC0)',
    base: 'https://raw.githubusercontent.com/freepats/electric-guitar-FSBS-clean/192cf0d9bf2c4ba6ead8e3524ba3f78818e4fe91/samples/bridge/',
    // One strength, so its two layers are two takes, played in turn.
    notes: Object.entries(FSBS).flatMap(([name, [s, key]]) => [0, 1].map((layer) => ({ s, key, layer, file: `${encodeURIComponent(name)}_s${6 - s}_0${layer + 1}.flac` }))),
  },
};

/** Longest a note rings: a slow bar's worth. It ends sooner once it has fallen QUIET below its loudest. */
const MAX_SEC = 4;
const QUIET = 10 ** (-42 / 20);
const PRE_ROLL_SEC = 0.002;
const FADE_IN_SEC = 0.002;
const FADE_OUT_SEC = 0.4;
const PAD_SEC = 0.006;
/** Every note is levelled to this RMS over its first half second, so a scale doesn't jump in volume between zones. */
const TARGET_RMS = 0.1;
/** Headroom kept after levelling: the loudest attack in a set peaks here, and the whole set scales to fit. */
const PEAK = 0.89;

const PINS = 'scripts/sample-pins.json';
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

async function source(url, file) {
  const path = join(CACHE, decodeURIComponent(file));
  if (!existsSync(path)) {
    const res = await fetch(url + file);
    if (!res.ok) throw new Error(`${url + file}: HTTP ${res.status}`);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, Buffer.from(await res.arrayBuffer()));
  }
  return path;
}

function decode(path) {
  const raw = execFileSync(FFMPEG, ['-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', String(RATE), '-'], { maxBuffer: 1 << 28 });
  return new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4).slice();
}

/** How long the note is worth keeping, in seconds. */
function ring(x, start) {
  const win = Math.round(0.05 * RATE);
  let top = 0;
  for (let i = start; i < start + MAX_SEC * RATE; i += win) {
    const v = Math.sqrt(x.subarray(i, i + win).reduce((s, v) => s + v * v, 0) / win);
    top = Math.max(top, v);
    if (v < top * QUIET) return (i - start) / RATE + FADE_OUT_SEC;
  }
  return MAX_SEC;
}

/**
 * From just before the string is let go to at most MAX_SEC, with short fades so neither end clicks. The pick drags
 * over some strings for up to 45 ms first, about 25 dB down: kept, it would make those notes late.
 */
function trim(x) {
  const peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const onset = x.findIndex((v) => Math.abs(v) > peak * 0.2);
  const start = Math.max(0, onset - Math.round(PRE_ROLL_SEC * RATE));
  const y = x.slice(start, Math.min(x.length, start + Math.round(ring(x, start) * RATE)));
  const fin = Math.round(FADE_IN_SEC * RATE);
  const fout = Math.min(Math.round(FADE_OUT_SEC * RATE), y.length >> 1);
  for (let i = 0; i < fin; i++) y[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fin);
  for (let i = 0; i < fout; i++) y[y.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fout);
  // Silence either side: Opus smears a sharp attack a few ms early, which would start the file mid-wave.
  const pad = Math.round(PAD_SEC * RATE);
  const out = new Float32Array(y.length + 2 * pad);
  out.set(y, pad);
  return out;
}

/** The note's tuning against equal temperament, in cents: the median of confident YIN frames after the attack. */
function cents(y, key) {
  const from = Math.round(0.08 * RATE);
  const to = Math.min(y.length - Math.round(FADE_OUT_SEC * RATE), Math.round(1.2 * RATE));
  // Searched only around the note: high notes otherwise read an octave up for most of their ring.
  const hz = 440 * 2 ** ((key - 69) / 12);
  const yin = new YinPitchTracker({ sampleRate: RATE, frameSize: 4096, hop: 512, minHz: hz / 1.4, maxHz: hz * 1.4 });
  const off = yin
    .pushCollect(y.subarray(from, to))
    .filter((f) => f.midiFloat !== null && f.confidence > 0.85)
    .map((f) => (f.midiFloat - key) * 100)
    .filter((c) => Math.abs(c) < 50)
    .sort((a, b) => a - b);
  if (off.length < 5) throw new Error(`key ${key}: only ${off.length} confident pitch frames`);
  return Math.round(off[off.length >> 1] * 10) / 10;
}

const rms = (y) => Math.sqrt(y.subarray(0, Math.round(0.5 * RATE)).reduce((s, v) => s + v * v, 0) / Math.min(y.length, 0.5 * RATE));

function encode(y, out) {
  const pcm = Buffer.from(y.buffer, y.byteOffset, y.byteLength);
  const input = ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', '-'];
  execFileSync(FFMPEG, [...input, '-c:a', 'libopus', '-b:a', '40k', '-application', 'audio', '-map_metadata', '-1', `${out}.webm`], { input: pcm });
  execFileSync(FFMPEG, [...input, '-c:a', 'libmp3lame', '-q:a', '4', '-map_metadata', '-1', '-write_xing', '1', `${out}.mp3`], { input: pcm });
}

/** A note's file name: its string, its key and its layer. */
const idOf = (n) => `${n.s}-${n.key}-${n.layer}`;

const zones = {};
const found = { sources: {}, levelled: {} };
const levelled = {};
for (const [kind, src] of Object.entries(SOURCES)) {
  const notes = [];
  for (const { s, key, layer, file } of src.notes) {
    const path = await source(src.base, file);
    const y = trim(decode(path));
    const gain = TARGET_RMS / rms(y);
    // Measured at the level it ships at: YIN hears the quietest recordings as silence.
    const level = y.map((v) => v * gain);
    notes.push({ s, key, layer, y, gain, cents: cents(level, key), source: sha(readFileSync(path)), file: decodeURIComponent(file) });
  }
  const loudest = Math.max(...notes.map((n) => n.y.reduce((m, v) => Math.max(m, Math.abs(v)), 0) * n.gain));
  const fit = Math.min(1, PEAK / loudest);
  for (const n of notes) {
    found.sources[`${kind}/${n.file}`] = n.source;
    for (let i = 0; i < n.y.length; i++) n.y[i] *= n.gain * fit;
    // The PCM that goes into the encoders, not their bytes: Opus output differs between ffmpeg builds by design.
    found.levelled[`${kind}/${idOf(n)}`] = sha(Buffer.from(n.y.buffer, n.y.byteOffset, n.y.byteLength));
  }
  levelled[kind] = notes;
  zones[kind] = notes.map(({ s, key, layer, cents }) => ({ s, key, layer, cents }));
  console.log(`${kind}: ${src.name}`);
}

// Checked before anything is written: a changed cache or ffmpeg decode would otherwise replace what ships
// and leave it in the tree even though the run fails.
if (!process.argv.includes('--update')) {
  const pinned = JSON.parse(readFileSync(PINS, 'utf8'));
  const drift = Object.entries(found).flatMap(([group, now]) =>
    [...new Set([...Object.keys(now), ...Object.keys(pinned[group])])].filter((k) => now[k] !== pinned[group][k]).map((k) => `${group} ${k}`));
  if (drift.length) throw new Error(`Not the pinned bytes (run with --update if deliberate):\n${drift.join('\n')}`);
}

// Encoded and checked in a staging folder, swapped in only once the checks pass; the pins are written last.
// A failed encode or check leaves the shipped samples and the pins exactly as they were.
const STAGE = `${OUT}.stage`;
rmSync(STAGE, { recursive: true, force: true });
// A throw anywhere until the swap (ffmpeg missing, a corrupt decode) takes the stage with it.
process.on('exit', (code) => code && rmSync(STAGE, { recursive: true, force: true }));
for (const [kind, notes] of Object.entries(levelled)) {
  mkdirSync(join(STAGE, kind), { recursive: true });
  for (const n of notes) encode(n.y, join(STAGE, kind, idOf(n)));
}
writeFileSync(join(STAGE, 'zones.json'), `{\n${Object.entries(zones).map(([k, zs]) => `  "${k}": [\n${zs.map((z) => `    ${JSON.stringify(z)}`).join(',\n')}\n  ]`).join(',\n')}\n}\n`);

// The tuning in zones.json and this check use the same YIN, so a bias in YIN itself would cancel: what this
// proves is that the codecs and guitar.ts's rate formula keep every note where YIN put it.
// The final check, on the files as shipped (decoded back from Opus and MP3): every recorded note, as it
// is and bent to the frets either side at the rate guitar.ts uses, lands within 3 cents of equal temperament,
// and no file starts or ends on a jump a speaker would click on.
const bend = (x, rate) => {
  const y = new Float32Array(Math.floor((x.length - 1) / rate));
  for (let i = 0; i < y.length; i++) {
    const p = i * rate;
    const j = Math.floor(p);
    y[i] = x[j] + (x[j + 1] - x[j]) * (p - j);
  }
  return y;
};
let worst = 0;
const fails = [];
for (const [kind, zs] of Object.entries(zones)) {
  for (const ext of ['webm', 'mp3']) {
    for (const z of zs) {
      const x = decode(join(STAGE, kind, `${idOf(z)}.${ext}`));
      const edge = Math.max(Math.abs(x[0]), Math.abs(x[x.length - 1]));
      if (edge > 0.01) fails.push(`${kind}/${idOf(z)}.${ext} edge ${edge.toFixed(3)}`);
      for (const m of [z.key - 1, z.key, z.key + 1]) {
        try {
          const off = cents(bend(x, 2 ** ((m - z.key - z.cents / 100) / 12)), m);
          worst = Math.max(worst, Math.abs(off));
          if (Math.abs(off) > 3) fails.push(`${kind} ${ext} midi ${m} via ${idOf(z)}: ${off} cents`);
        } catch (err) {
          fails.push(`${kind} ${ext} midi ${m} via ${idOf(z)}: ${err.message}`);
        }
      }
    }
  }
}
console.log(`tuning: worst ${worst} cents over every recorded note and the frets either side, both codecs`);
if (fails.length) {
  rmSync(STAGE, { recursive: true, force: true });
  throw new Error(`Samples fail the checks (nothing shipped was changed):\n${fails.join('\n')}`);
}
// The whole folder swaps in two renames, so no crash can leave new samples beside an old zones.json.
const OLD = `${OUT}.old`;
rmSync(OLD, { recursive: true, force: true });
renameSync(OUT, OLD);
try {
  renameSync(STAGE, OUT);
} catch (e) {
  renameSync(OLD, OUT);
  throw e;
}
rmSync(OLD, { recursive: true, force: true });
if (process.argv.includes('--update')) {
  writeFileSync(PINS, JSON.stringify(found, null, 2) + '\n');
  console.log(`pins rewritten: ${Object.keys(found.sources).length} sources, ${Object.keys(found.levelled).length} levelled notes`);
}
