/*
 * Plays a score on the guitar in hand: a riff, a tab, or a song's chords and tab together. The sound keeps its own time
 * whatever the page is doing (liveScore.ts, or fileScore.ts for Safari on a Mac), and the screen reads its position off
 * that same clock. It stops when the mic turns on: the app must never hear its own guitar as the player's.
 */
import { guitarKind } from '../app/guitar';
import { fileScore } from './fileScore';
import { playsFiles } from './files';
import { startGuitar, warmGuitar, type Want } from './guitar';
import { STOP_SEC, TAIL_SEC } from './hand';
import { liveScore } from './liveScore';
import { claimSpeaker, freeSpeaker, micIsOn, onMic, SoundProblem } from './speaker';

/** One string sounded. Times (`t`, `until`) are in the score's own unit; `play`'s speed says how many pass in a second. */
export type Hit = {
  t: number;
  /** Seconds after `t`, for a strum's roll across the strings. */
  lag?: number;
  /** String in tab order, 0 = high e. A new hit on a string stops the one before it, within a part. */
  s: number;
  /** Which guitar: a song's chords and its tab ring apart. */
  part?: number;
  midi: number;
  gain: number;
  hard?: boolean;
  slurred?: boolean;
  /** A string slapped dead: a short, dull knock. */
  dead?: boolean;
  /** When the hand lets it go; absent, it rings until its string is struck again. */
  until?: number;
  /** Slides and bends: the pitch reaches `semis` from the plucked note at `t`, moving for at most `over`. */
  glides?: { t: number; semis: number; over: number }[];
  /** Vibrato from here to the note's end. */
  waver?: number;
};
export type Score = { /** In time order. */ hits: readonly Hit[]; length: number };

export type Span = { from: number; to: number };
export type Playing = {
  /** Where the sound is now, in the score's unit. */
  pos: () => number;
  setSpeed: (speed: number) => void;
  setLoop: (loop: Span | null) => void;
  seek: (to: number) => void;
  stop: () => void;
};
/** A score being sounded, whichever way this browser does it. */
export type Sounding = Omit<Playing, 'stop'> & {
  /** Moves for as long as sound comes out. */
  clock: () => number;
  /** The sound was taken away: another speaker replaced this one, or the Mac paused it. */
  lost: () => boolean;
  tick: () => void;
  /** Lets what rings fade over `fade` seconds, and plays nothing more. */
  finish: (fade: number) => void;
  /** Silent at once. */
  mute: () => void;
  close: () => void;
};

const TICK_MS = 100;
/** The clock standing still this long means nothing is heard. */
const STUCK_MS = 1500;

const wants = (score: Score): Want[] => score.hits.map(({ midi, s, hard }) => ({ midi, s, hard }));

/** Loads what `score` needs before the press. */
export const warmScore = (score: Score) => warmGuitar(guitarKind.ready(), wants(score));

type Options = {
  /** Score units a second. */
  speed: number;
  from?: number;
  loop?: Span | null;
  /** Playback ended without `stop`: at the end, for the mic or another score, or with the SoundProblem that stopped it. */
  onEnd: (problem?: SoundProblem) => void;
};

/** The one score playing, and how a new one ends it. */
let current: { playing: Playing; replace: () => void } | null = null;
let presses = 0;

/**
 * Starts `score`. Call it from the press. Null when that press no longer counts once the sound is ready: another
 * came after it, or the page was put away. Rejects with a SoundProblem when nothing would be heard.
 */
export async function playScore(score: Score, { speed, from = 0, loop = null, onEnd }: Options): Promise<Playing | null> {
  if (micIsOn()) throw new SoundProblem('mic');
  const press = ++presses;
  const seen = !document.hidden;
  /** Whether the press still counts. Throws when the mic took its place. */
  const stands = () => {
    if (press !== presses) return false;
    if (micIsOn()) throw new SoundProblem('mic');
    if (!seen || !document.hidden) return true;
    if (!current) freeSpeaker();
    return false;
  };
  let sound: Sounding;
  if (playsFiles()) {
    const ready = await fileScore(guitarKind.ready(), wants(score), score, from, speed, loop);
    try {
      if (!stands()) return ready.drop(), null;
      current?.replace();
      sound = await ready.start();
      if (!stands()) return ready.drop(), null;
    } catch (err) {
      ready.drop();
      throw err;
    }
  } else {
    const { c, guitar } = await startGuitar(guitarKind.ready(), wants(score));
    if (!stands()) return null;
    current?.replace();
    // A score that ended while this one loaded has let the speaker go.
    claimSpeaker();
    sound = liveScore(c, guitar, score, from, speed, loop);
  }
  let over = false;

  function finish(fade: number) {
    over = true;
    if (current?.playing === playing) current = null;
    clearInterval(timer);
    unmic();
    document.removeEventListener('visibilitychange', onHidden);
    sound.finish(fade);
    // The last notes are still the app's own.
    const unmicTail = onMic(sound.mute);
    setTimeout(() => {
      unmicTail();
      sound.close();
      if (!current) freeSpeaker();
    }, fade * 1000 + 100);
  }
  const end = (fade: number, problem?: SoundProblem) => {
    if (over) return;
    finish(fade);
    onEnd(problem);
  };

  let ticked = { clock: sound.clock(), wall: performance.now() };
  const timer = setInterval(() => {
    if (sound.lost()) return end(STOP_SEC);
    const wall = performance.now();
    const clock = sound.clock();
    if (clock !== ticked.clock) ticked = { clock, wall };
    // A timer that slept says nothing about the clock: it's judged only against ticks that came on time.
    else if (wall - ticked.wall > STUCK_MS) return end(STOP_SEC, new SoundProblem('stuck'));
    sound.tick();
    if (sound.pos() >= score.length) end(TAIL_SEC);
  }, TICK_MS);
  const unmic = onMic(() => end(STOP_SEC));
  // A phone cuts the sound of a page put away, and a hidden tab's timers sleep, so it stops there with its place kept.
  const onHidden = () => document.hidden && end(STOP_SEC);
  document.addEventListener('visibilitychange', onHidden);

  const playing: Playing = {
    pos: () => Math.min(score.length, sound.pos()),
    setSpeed: (speed) => void (!over && sound.setSpeed(speed)),
    setLoop: (to) => void (!over && sound.setLoop(to)),
    seek: (to) => void (!over && sound.seek(to)),
    stop: () => void (!over && finish(STOP_SEC)),
  };
  current = { playing, replace: () => end(STOP_SEC) };
  return playing;
}
