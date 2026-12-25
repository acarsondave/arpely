import { expect, it, vi } from 'vitest';
import { FakeTrack, fakeStream, setup } from './input.fixture';
import { trackName } from './trackName';

const track = (deviceId: string, label: string) => Object.assign(new FakeTrack(label), { getSettings: () => ({ deviceId }) });
const named = (deviceId: string, label: string) => trackName(track(deviceId, label) as unknown as MediaStreamTrack);

it.each([
  ['default', 'Default - AirPods (Bluetooth)', 'AirPods (Bluetooth)'],
  ['default', 'Standard - Mikrofon (Realtek(R) Audio)', 'Mikrofon (Realtek(R) Audio)'],
  ['communications', 'Communications - Headset (WH-1000XM4)', 'Headset (WH-1000XM4)'],
  ['default', 'Default - Scarlett - Input 1', 'Scarlett - Input 1'],
  ['default', 'Default', 'Default'],
  ['3f9c', 'Scarlett - Input 1', 'Scarlett - Input 1'],
  ['3f9c', '', 'Microphone'],
])('on %s, "%s" is called "%s"', (deviceId, label, shown) => {
  expect(named(deviceId, label)).toBe(shown);
});

it('shows only the name, and leaves the browser’s own label in the diagnostics', async () => {
  const tracks: FakeTrack[] = [];
  const getUserMedia = async () => fakeStream((tracks[tracks.length] = track('default', 'Default - Scarlett 2i2 USB')));
  const { input, microphonesChanged } = setup({ getUserMedia });
  const shown = new Set<string>();
  input.subscribe(() => {
    const state = input.getState();
    if (state.status === 'live') shown.add(state.device);
  });
  await input.start();
  expect(input.micInfo()?.device).toBe('Default - Scarlett 2i2 USB');
  // Named again when the microphones change, and when iOS ends the track and it is asked for afresh.
  const changed = vi.fn();
  input.subscribe(changed);
  microphonesChanged();
  await vi.waitFor(() => expect(changed).toHaveBeenCalled());
  changed.mockClear();
  tracks[0]?.end();
  await vi.waitFor(() => expect(changed).toHaveBeenCalled());
  expect(tracks).toHaveLength(2);
  expect([...shown]).toEqual(['Scarlett 2i2 USB']);
});
