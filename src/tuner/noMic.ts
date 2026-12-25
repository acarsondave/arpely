import type { InputState } from '../audio/input';

/* No mic: the title names the cause (permission or hardware) and the line under it is the fix. An error
   the player must act on stays inline, not in a tip. */
export const NO_MIC: Partial<Record<InputState['status'], { title: string; fix: string }>> = {
  denied: {
    title: 'Microphone blocked',
    fix: 'Arpely needs mic permission. Use the lock or tune icon in the address bar, set Microphone to Allow, then try again.',
  },
  'no-device': {
    title: 'No microphone found',
    fix: 'Plug in a mic or audio interface, then try again.',
  },
  'device-lost': {
    title: 'Microphone disconnected',
    fix: 'Plug it back in, or pick another input, then try again.',
  },
  busy: {
    title: 'Another app has the microphone',
    fix: 'A call or recording app is holding it. Close that app, then try again.',
  },
  unavailable: {
    title: 'This browser can’t use a microphone',
    fix: 'Open Arpely in Chrome, Safari, Edge or Firefox.',
  },
  failed: {
    title: 'The microphone didn’t start',
    fix: 'Try again. If it keeps failing, reconnect it.',
  },
};
