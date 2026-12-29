import { expect, it, vi } from 'vitest';

const io = vi.hoisted(() => ({ mic: { status: 'live', device: 'Built-in Microphone' }, kept: { 'Old Buds (Bluetooth)|Built-in Microphone': 0.21 } as Record<string, number | null>, saved: vi.fn(() => Promise.resolve()) }));
vi.mock('./browser', () => ({ audioInput: { getState: () => io.mic, subscribe: () => () => {} } }));
vi.mock('../store/prefs', () => ({ getPref: () => Promise.resolve(io.kept), setPref: io.saved }));

const list = (output: string) => [{ kind: 'audioinput', deviceId: 'u', label: 'USB Mic' }, ...(output ? [{ kind: 'audiooutput', deviceId: 'default', label: `Default - ${output}` }] : [])];
let output = 'Old Buds (Bluetooth)';
vi.stubGlobal('navigator', { mediaDevices: { enumerateDevices: () => Promise.resolve(list(output)), addEventListener: () => {} } });

const { clickUnheard, lookForHeadphones } = await import('./soundOut');
const { isNewPair, keepDelay, measuredDelay, pairInUse, pairsRead, roundTrip, wayToEar } = await import('./headphonePair');
const wear = async (name: string) => {
  output = name;
  void lookForHeadphones(io.mic.device, false);
  await pairsRead();
};

it('asks once for each pair and mic, and never again once measured or skipped', async () => {
  await wear('Old Buds (Bluetooth)');
  expect([pairInUse(), measuredDelay(), isNewPair()]).toEqual(['Old Buds (Bluetooth)|Built-in Microphone', 0.21, false]);
  await wear('New Buds (Bluetooth)');
  expect([measuredDelay(), isNewPair()]).toEqual([null, true]);
  await keepDelay(pairInUse() ?? '', 0.18);
  expect([measuredDelay(), isNewPair()]).toEqual([0.18, false]);
  io.mic = { status: 'live', device: 'USB Mic' };
  expect(isNewPair()).toBe(true);
  await keepDelay(pairInUse() ?? '', null);
  expect([measuredDelay(), isNewPair()]).toEqual([null, false]);
});

it('never takes a speaker the browser names for headphones, however quiet the click is', async () => {
  await wear('MacBook Speakers (Built-in)');
  clickUnheard(true);
  expect([pairInUse(), isNewPair()]).toEqual([null, false]);
  clickUnheard(false);
});

it.each([['Bluetooth headset', 'Bluetooth headset|USB Mic'], ['', '|USB Mic']])('keeps a pair called "%s" until it is really unplugged: the next one has the same name', async (name, key) => {
  await wear(name);
  if (!name) clickUnheard(true);
  expect([pairInUse(), isNewPair()]).toEqual([key, true]);
  io.saved.mockClear();
  await keepDelay(key, 0.25);
  // A browser can announce a change when the mic opens, with everything still in place.
  await wear(name);
  expect([measuredDelay(), io.saved.mock.calls.length]).toEqual([0.25, 0]);
  await wear('MacBook Speakers (Built-in)');
  await wear(name);
  if (!name) clickUnheard(true);
  expect([measuredDelay(), isNewPair()]).toEqual([null, true]);
  clickUnheard(false);
});

it('times notes by the whole way round and shows the beat by the way out, once measured', async () => {
  const graph = { latency: () => 0.02 };
  io.mic = { status: 'live', device: 'Built-in Microphone' };
  await wear('Speakers (Built-in)');
  expect([roundTrip(graph), wayToEar(graph)]).toEqual([0.02, 0.02]);
  await wear('Old Buds (Bluetooth)');
  expect([roundTrip(graph), wayToEar(graph)]).toEqual([0.21, 0.21]);
  // Through the headphones' own mic, about half of it is the way back.
  io.mic = { status: 'live', device: 'AirPods Pro' };
  await wear('Old Buds (Bluetooth)');
  await keepDelay(pairInUse() ?? '', 0.3);
  expect([roundTrip(graph), wayToEar(graph)]).toEqual([0.3, 0.15]);
});
