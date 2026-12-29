import { useEffect, useState, useSyncExternalStore } from 'react';
import { devices, micPermission } from './devices';
import { createGraph } from './graph';
import { AudioInput, type AudioEnv, type InputState } from './input';
import { MicLease } from './lease';
import { scriptedEnv, type InputScript } from './scripted';
import { lookForHeadphones } from './soundOut';
import { micOn } from './speaker';
import { onVisible } from './visible';

const browserEnv: AudioEnv = {
  supported: typeof AudioContext !== 'undefined' && typeof AudioWorkletNode !== 'undefined' && !!navigator.mediaDevices?.getUserMedia,
  // Late-bound: a fixture swaps the input.
  permission: () => micPermission(() => void audioInput.checkPermission()),
  getUserMedia: (constraints) => navigator.mediaDevices.getUserMedia(constraints),
  devices,
  createGraph,
  gesture: () => navigator.userActivation?.isActive ?? true, // Safari before 16.4 can't say: assume a tap.
  visible: () => document.visibilityState === 'visible',
  wait: (ms) => new Promise((done) => setTimeout(done, ms)),
  onVisible,
};

/** The app's one microphone. */
export let audioInput = new AudioInput(browserEnv);
// 'starting' is set before the mic is asked for, so the page never claims playback at that moment.
audioInput.subscribe(() => micOn(['starting', 'live'].includes(audioInput.getState().status)));
/** The fixture's script while one runs, so a chord drill can hear its strums. */
export let inputScript: InputScript | null = null;
const findHeadphones = () => {
  const mic = audioInput.getState();
  if (mic.status === 'live') void lookForHeadphones(mic.device, devices.handheld);
};
audioInput.subscribe(findHeadphones);
// With the mic off as well, or headphones swapped between two drills would pass for the same pair.
if (browserEnv.supported)
  devices.onChange(() => {
    const mic = audioInput.getState();
    void lookForHeadphones(mic.status === 'live' ? mic.device : '', devices.handheld);
  });
void audioInput.checkPermission();

/**
 * Fixture mode only (src/app/fixtures.ts), before the first render: swaps the microphone for a live
 * scripted one, so the design gate can compare the screens that show a live input. The condition is
 * a build-time constant, so production builds drop the body.
 */
export function scriptInput(script: InputScript) {
  if (!(import.meta.env.DEV || import.meta.env.MODE === 'fixture')) throw new Error('scriptInput runs only in fixture mode');
  inputScript = script;
  audioInput = new AudioInput(scriptedEnv(script));
  // Only a granted mic starts live; an unanswered prompt would never settle, so the screen asks for it.
  return (script.permission ?? 'granted') === 'granted' ? audioInput.start() : audioInput.checkPermission();
}

/** A MicLease on the app's mic, released when the component unmounts. */
export function useMicLease(): MicLease {
  const [lease] = useState(() => new MicLease(audioInput));
  useEffect(() => {
    lease.adopt();
    return () => lease.release();
  }, [lease]);
  return lease;
}

export function useInputState(): InputState {
  // The same read serves a server render (the tests render drills to a string).
  return useSyncExternalStore(audioInput.subscribe, audioInput.getState, audioInput.getState);
}

/** Bars to light are whole steps, so the level is quantised before it reaches React. */
const STEPS = 16;

/** The live input level 0-1, sampled once per frame while the mic is live; null when it isn't. */
export function useInputLevel(): number | null {
  const live = useInputState().status === 'live';
  const [level, setLevel] = useState(0);
  useEffect(() => {
    if (!live) return;
    let frame = requestAnimationFrame(function tick() {
      setLevel(Math.round((audioInput.level ?? 0) * STEPS) / STEPS);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [live]);
  return live ? level : null;
}
