import { expect, it, vi } from 'vitest';

const io = vi.hoisted(() => ({ mic: { status: 'live', device: 'Built-in Microphone' }, kept: { 'Old Buds (Bluetooth)|Built-in Microphone': 0.21 } as Record<string, number | null>, saved: () => Promise.resolve() }));
vi.mock('./browser', () => ({ audioInput: { getState: () => io.mic, subscribe: () => () => {} } }));
vi.mock('../store/prefs', () => ({ getPref: () => Promise.resolve(io.kept), setPref: io.saved }));

const list = (output: string) => [{ kind: 'audiooutput', deviceId: 'default', label: `Default - ${output}` }];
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

it('takes a speaker for no pair, until a drill can’t hear its own click', async () => {
  await wear('MacBook Speakers (Built-in)');
  expect([pairInUse(), isNewPair()]).toEqual([null, false]);
  clickUnheard(true);
  expect([pairInUse(), isNewPair()]).toEqual(['|USB Mic', true]);
  clickUnheard(false);
  expect(pairInUse()).toBeNull();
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
  await keepDelay(pairInUse() ?? '', 0.3);
  expect([roundTrip(graph), wayToEar(graph)]).toEqual([0.3, 0.15]);
});
