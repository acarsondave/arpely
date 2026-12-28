/*
 * The coach counting a drill in: "three, two, one", each word on its own beat. The words are one small set that ships
 * with the app for every voice (public/coach/count.<hash>), so a voice saved long ago can count too.
 */
import { activeVoice } from '../app/coachVoices';
import { coachVoice } from '../app/coachVoice';
import { bookLine } from './coach';
import count from './coachCount.json';
import { readClip } from './coachFiles';

const WORDS = ['three', 'two', 'one'] as const;

let ready: { voice: string; words: AudioBuffer[] } | null = null;
let loading = '';

/** A folder is `v2.<hash>`: its name is the voice's id. */
const voiceInUse = () => activeVoice()?.dir.split('.')[0] ?? '';

/** Decoded without the coach's context, which only a tap can make. */
async function decode(voice: string): Promise<AudioBuffer[]> {
  const c = new OfflineAudioContext(1, 1, 48_000);
  return Promise.all(WORDS.map(async (w) => c.decodeAudioData(await readClip(count.dir, `${voice}-${w}`))));
}

/** Loads the count in the voice in use, so it is there when the beats are. */
export function loadCount() {
  const voice = voiceInUse();
  if (!voice || !coachVoice.get() || ready?.voice === voice || loading === voice) return;
  loading = voice;
  decode(voice)
    .then((words) => void (ready = { voice, words }))
    .catch((err: unknown) => console.warn('Coach voice: the count did not load, so the beats stay silent.', err))
    .finally(() => {
      if (loading === voice) loading = '';
    });
}

/**
 * Books the count: the first word in `inMs`, then one every `stepMs`. Returns how much later than that it comes, in ms,
 * for the beats to wait as long, or null when it is silent: the voice is off, or the words aren't here yet.
 */
export function sayCount(inMs: number, stepMs: number): number | null {
  if (!coachVoice.get() || !ready || ready.voice !== voiceInUse()) return null;
  const wait = bookLine(ready.words, inMs / 1000, stepMs / 1000);
  return wait === null ? null : wait * 1000;
}
