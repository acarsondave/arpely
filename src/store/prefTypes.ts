/** The device preferences kept in the `prefs` store, one record per key, and the shapes some of them hold. */
import type { TempoPrefs } from './tempoPrefs';
/** Filming resolution: 720p keeps clips small, 1080p shows the fretting hand sharper. */
export type VideoQuality = '720p' | '1080p';

/** The guitar in hand, picked in Quick Setup. */
export type GuitarKind = 'acoustic' | 'nylon' | 'electric';

/** A practice reminder: a time and the weekdays it fires on (Monday first). */
export type Reminder = {
  on: boolean;
  /** 24-hour local time, "HH:MM". */
  time: string;
  /** Seven flags, Monday to Sunday. */
  days: boolean[];
  /** Show a notification at the time while the app is open or installed; needs the browser's permission. */
  notify: boolean;
};

/** Device preferences, one record per key. */
export type Prefs = TempoPrefs & {
  /** When each synced pref was last changed here or on another device (ms), so sync keeps the newer edit. */
  edited: Record<string, number>;
  /** The input the user picked in Settings; the browser default when unset. */
  inputDeviceId: string;
  /** Seconds from a click to its sound reaching the mic, by headphones and mic (src/audio/headphonePair.ts); null where the player skipped the check. */
  headphoneDelays: Record<string, number | null>;
  /** Capo fret for chord shapes (0 = no capo). Quick Setup. */
  capo: number;
  /** The guitar in hand; acoustic when unset. */
  guitar: GuitarKind;
  /** The practice reminder (Settings → Reminder); off when unset. */
  reminder: Reminder;
  /** Camera resolution for filming (Settings → Practice video); 720p when unset. */
  videoQuality: VideoQuality;
  /** The coach speaking between drills; unset means on. */
  coachVoice: boolean;
  /** The app's guitar playing a song's chart; unset means on. */
  songSound: boolean;
  /** Which grades of the right chord a drill counts (Settings, Matching); standard when unset. */
  matching: Matching;
  /** The coach's voice, by id (src/audio/coachVoices.json); the app's own voice when unset. */
  coachVoiceId: string;
  /** The one-time note that the mic only listens while a drill runs. */
  micTipSeen: boolean;
  /** The tuner's tuning, by name (src/audio/tunings.ts); Standard when unset. */
  tuning: string;
  /** The tuner's A4 in hertz; 440 when unset. */
  refHz: number;
  /** The tuner shows exact cents instead of tenths of a semitone; off when unset. */
  tunerPrecise: boolean;
  /** The tuner's headstock drawing: '3+3' or 'inline'; '3+3' when unset. */
  tunerHeadstock: string;
  earQuiet: boolean; // Ear training without the mic on this device: the player says how it went. Off when unset.
  /** The setup of the interval quiz that ear training replaced. Nothing reads it; accounts still hold it. */
  earConfig: { answer: string; intervals: string[]; ways: string[] };
  /** Scales' and Spider's last setups; read back through asScaleConfig and asSpiderConfig. */
  scalesConfig: { scale: string; key: string; position: number; up: boolean; down: boolean; click: boolean };
  spiderConfig: { fret: number; bpm: number; click: boolean; ramp: boolean };
  /** The course module whose padlock has lifted on Today, so the lift plays once per unlock. */
  liftedModule: number;
  /** Strum patterns made in Settings, each a 4/4 bar written the way a task's strum is ("D-DU-UDU"). */
  strumPatterns: { name: string; strum: string }[];
  /** When a session asks "Film today?" (Settings → Practice video); every session when unset. */
  filmSchedule: FilmSchedule;
  /** The day "Not today" was answered, as a dateKey: no more asking that day. */
  filmSkipped: string;
  /** The last tuning check before a note drill: when, tuning, A4 in Hz (absent: 440), each string's cents off low E first (null: not heard). */
  tuneCheck: { at: number; tuning: string; refHz?: number; cents: (number | null)[] };
};

/** strict: clean only. standard: clean and partial. */
export type Matching = 'standard' | 'strict';

/** Weekly asks on the ticked days, Every session always, Manual never. */
export type FilmSchedule = {
  mode: 'weekly' | 'every' | 'manual';
  /** Seven flags, Monday to Sunday; read only in Weekly. */
  days: boolean[];
};
