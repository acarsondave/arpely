import { expect, it, vi } from 'vitest';
import { headphones, headphonesOf, headphonesRead, lookForHeadphones, micIsWorn } from './soundOut';

const input = (...labels: string[]) => labels.map((label) => ({ kind: 'audioinput' as const, deviceId: label === 'Default' ? 'default' : label, label }));
/** Chrome's list of outputs: the one in use under "default", then each by itself. */
const outputs = (inUse: string, ...rest: string[]) => [{ kind: 'audiooutput' as const, deviceId: 'default', label: `Default - ${inUse}` }, ...[inUse, ...rest].map((label) => ({ kind: 'audiooutput' as const, deviceId: label, label }))];

it.each(['AirPods Pro (Bluetooth)', 'WH-1000XM4 (Bluetooth)', 'External Headphones (Built-in)', 'Headphones (Realtek(R) Audio)', 'Headset (Jabra Evolve2 Hands-Free)', 'USB Headset (046d:0a8f)'])('knows a computer’s sound goes to %s', (name) => {
  expect(headphonesOf([...input('MacBook Pro Microphone (Built-in)'), ...outputs(name, 'MacBook Pro Speakers (Built-in)')], 'MacBook Pro Microphone (Built-in)', false)).toBe(name);
});

it('takes a speaker for a speaker, with headphones connected but not in use too', () => {
  for (const name of ['MacBook Pro Speakers (Built-in)', 'Speakers (Realtek(R) Audio)', 'LG Monitor (HDMI)']) expect(headphonesOf([...input('AirPods Pro (Bluetooth)'), ...outputs(name, 'AirPods Pro (Bluetooth)')], 'MacBook Pro Microphone (Built-in)', false)).toBeNull();
});

it('says nothing where the browser names no output, or not the one in use', () => {
  expect(headphonesOf(input('MacBook Pro Microphone', 'AirPods Pro'), 'MacBook Pro Microphone', false)).toBeNull();
  expect(headphonesOf([{ kind: 'audiooutput', deviceId: 'a1', label: 'AirPods Pro' }, { kind: 'audiooutput', deviceId: 'b2', label: 'Built-in Output' }], '', false)).toBeNull();
  expect(headphonesOf([{ kind: 'audiooutput', deviceId: 'default', label: '' }], '', false)).toBeNull();
});

it('goes by the microphone on a phone', () => {
  expect(headphonesOf(input('iPhone Microphone', 'AirPods Pro'), 'AirPods Pro', true)).toBe('AirPods Pro');
  expect(headphonesOf(input('iPhone Microphone', 'Headset Microphone'), 'Headset Microphone', true)).toBe('Headset Microphone');
  for (const list of [['iPhone Microphone'], ['iPhone Microphone', 'AirPods Pro']]) expect(headphonesOf(input(...list), 'iPhone Microphone', true)).toBeNull();
  // Android's default has no name to go by, but the list has.
  expect(headphonesOf(input('Default', 'Speakerphone', 'Headset earpiece', 'Bluetooth headset'), 'Default', true)).toBe('Bluetooth headset');
  expect(headphonesOf(input('Default', 'Speakerphone', 'Headset earpiece'), 'Default', true)).toBeNull();
});

it('knows an Android phone in headphones listens through them, though it calls the mic Default', async () => {
  vi.stubGlobal('navigator', { mediaDevices: { enumerateDevices: () => Promise.resolve(input('Default', 'Speakerphone', 'Bluetooth headset')) } });
  await lookForHeadphones('Default', true);
  expect(micIsWorn()).toBe(true);
  // An iPhone gives the product's name, which needn't say that it is wireless.
  vi.stubGlobal('navigator', { mediaDevices: { enumerateDevices: () => Promise.resolve(input('iPhone Microphone', 'Bose QC45')) } });
  await lookForHeadphones('Bose QC45', true);
  expect(micIsWorn()).toBe(true);
  vi.stubGlobal('navigator', { mediaDevices: { enumerateDevices: () => Promise.resolve(input('iPhone Microphone', 'Headset Microphone')) } });
  await lookForHeadphones('Headset Microphone', true);
  expect(micIsWorn()).toBe(false);
  // On a wire the mic hangs on the cable.
  vi.stubGlobal('navigator', { mediaDevices: { enumerateDevices: () => Promise.resolve(input('Default', 'Speakerphone', 'Wired headset')) } });
  await lookForHeadphones('Default', true);
  expect(micIsWorn()).toBe(false);
  vi.stubGlobal('navigator', { mediaDevices: { enumerateDevices: () => Promise.resolve(outputs('AirPods Pro (Bluetooth)')) } });
  await lookForHeadphones('MacBook Pro Microphone (Built-in)', false);
  expect(micIsWorn()).toBe(false);
  vi.unstubAllGlobals();
});

it('is not read until the newest look is, when a device event overtakes the first', async () => {
  const answers: ((list: MediaDeviceInfo[]) => void)[] = [];
  vi.stubGlobal('navigator', { mediaDevices: { enumerateDevices: () => new Promise((done) => answers.push(done)) } });
  void lookForHeadphones('Mic', false);
  const seen = headphonesRead().then(headphones);
  void lookForHeadphones('Mic', false);
  for (const done of answers) {
    done(outputs('New Buds (Bluetooth)') as MediaDeviceInfo[]);
    await new Promise((later) => setTimeout(later));
  }
  expect(await seen).toBe('New Buds (Bluetooth)');
  vi.unstubAllGlobals();
});
