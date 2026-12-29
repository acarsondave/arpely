import { expect, it, vi } from 'vitest';

vi.mock('../store/prefs', () => ({ getPref: () => Promise.resolve({}), setPref: () => Promise.resolve() }));
const io = vi.hoisted(() => ({ names: ['Default', 'Speakerphone', 'Bluetooth headset'], changed: [] as (() => void)[] }));
vi.stubGlobal('AudioContext', vi.fn());
vi.stubGlobal('AudioWorkletNode', vi.fn());
vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: () => {} });
vi.stubGlobal('navigator', {
  userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/143.0 Mobile',
  maxTouchPoints: 5,
  permissions: { query: () => Promise.resolve({ state: 'granted', addEventListener: () => {} }) },
  mediaDevices: {
    getUserMedia: () => Promise.reject(new Error('not in this test')),
    enumerateDevices: () => Promise.resolve(io.names.map((label) => ({ kind: 'audioinput', deviceId: label.toLowerCase(), label }))),
    addEventListener: (_: string, l: () => void) => void io.changed.push(l),
  },
});
const { audioInput } = await import('./browser');
const { isNewPair, keepDelay, measuredDelay, pairInUse, pairsRead } = await import('./headphonePair');

const plug = async (...names: string[]) => {
  io.names = ['Default', 'Speakerphone', ...names];
  io.changed.forEach((l) => l());
  await pairsRead();
};

it('takes headphones swapped while the mic was off for a new pair, though they have the same name', async () => {
  const state = vi.spyOn(audioInput, 'getState');
  const mic = (on: boolean) => void state.mockReturnValue((on ? { status: 'live', device: 'Default' } : { status: 'off' }) as ReturnType<typeof audioInput.getState>);
  mic(true);
  await plug('Bluetooth headset');
  await keepDelay(pairInUse() ?? '', 0.25);
  mic(false);
  await plug('Bluetooth headset');
  mic(true);
  expect([measuredDelay(), isNewPair()]).toEqual([0.25, false]);
  mic(false);
  await plug();
  await plug('Bluetooth headset');
  mic(true);
  expect([measuredDelay(), isNewPair()]).toEqual([null, true]);
});
