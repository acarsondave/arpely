import { describe, expect, it, vi } from 'vitest';
import { browser, mics } from './headset.fixture';
import type { FakeTrack } from './input.fixture';
import { isHandheld, micAhead, micInstead } from './micChoice';

describe('headphones on a phone', () => {
  const PHONE = ['iPhone Microphone', 'Dave’s AirPods Pro'];
  const phone = (labels: string[]) => browser(labels, { handheld: true });

  it('listens on the headphones, so the sound stays in them, and goes straight there the next time', async () => {
    const { input, tracks, asked } = phone(PHONE);
    await input.start();
    expect(input.getState()).toEqual({ status: 'live', device: 'Dave’s AirPods Pro' });
    expect(tracks.map((t) => t.stopped)).toEqual([true, false]);
    await input.stop();
    asked.length = 0;
    await input.start();
    expect(asked).toEqual([{ exact: 'Dave’s AirPods Pro' }]);
  });

  it('stays on headphones that send nothing for a while, since leaving them takes the sound along', async () => {
    const { input, graphs, asked } = phone(PHONE);
    await input.start();
    const before = asked.length;
    for (let t = 0; t < 10; t += 0.25) graphs[0]?.onBlock?.(new Float32Array(128), t);
    await new Promise((done) => setTimeout(done, 0));
    expect(asked).toHaveLength(before);
    expect(input.getState()).toEqual({ status: 'live', device: 'Dave’s AirPods Pro' });
  });

  it('keeps the sound in the headphones even when the phone’s mic was picked once, and uses it without them', async () => {
    const { input, tracks, present } = phone(PHONE);
    await input.start('iPhone Microphone');
    expect(input.getState()).toEqual({ status: 'live', device: 'Dave’s AirPods Pro' });
    present.pop();
    tracks.at(-1)?.end();
    await vi.waitFor(() => expect(input.getState()).toEqual({ status: 'live', device: 'iPhone Microphone' }));
  });

  it('goes back to a picked interface when headphones take over its track', async () => {
    const { input, tracks, present } = phone(['iPhone Microphone', 'Scarlett 2i2 USB']);
    await input.start('Scarlett 2i2 USB');
    present.push('AirPods');
    const track = tracks[0] as FakeTrack;
    track.label = 'AirPods';
    track.dispatchEvent(new Event('configurationchange'));
    await vi.waitFor(() => expect(tracks).toHaveLength(2));
    await vi.waitFor(() => expect(track.stopped).toBe(true));
    expect(input.getState()).toEqual({ status: 'live', device: 'Scarlett 2i2 USB' });
  });

  it('follows headphones however often they come and go', async () => {
    const { input, tracks, present, microphonesChanged } = phone(['iPhone Microphone']);
    await input.start();
    for (let i = 0; i < 7; i++) {
      present.push('AirPods');
      microphonesChanged();
      await vi.waitFor(() => expect(input.getState()).toEqual({ status: 'live', device: 'AirPods' }));
      present.pop();
      tracks.at(-1)?.end();
      await vi.waitFor(() => expect(input.getState()).toEqual({ status: 'live', device: 'iPhone Microphone' }));
    }
  });

  it('goes on with the phone’s mic when headphones that took over its track are switched off', async () => {
    const { input, tracks, present } = phone(['iPhone Microphone']);
    await input.start();
    const track = tracks[0] as FakeTrack;
    track.label = 'AirPods';
    // Safari's track carries the headphones' id, which is gone once they are.
    track.getSettings = () => ({ deviceId: 'AirPods' });
    expect(present).toEqual(['iPhone Microphone']);
    track.end();
    await vi.waitFor(() => expect(tracks).toHaveLength(2));
    await vi.waitFor(() => expect(input.getState()).toEqual({ status: 'live', device: 'iPhone Microphone' }));
  });

  it('follows headphones that keep reconnecting when the phone’s mic was picked', async () => {
    const { input, tracks, present, microphonesChanged } = phone(['iPhone Microphone']);
    await input.start('iPhone Microphone');
    for (let i = 0; i < 7; i++) {
      present.push('AirPods');
      microphonesChanged();
      await vi.waitFor(() => expect(input.getState()).toEqual({ status: 'live', device: 'AirPods' }));
      present.pop();
      tracks.at(-1)?.end();
      await vi.waitFor(() => expect(input.getState()).toEqual({ status: 'live', device: 'iPhone Microphone' }));
    }
  });

  it('picks the headphones when an interface is connected too', async () => {
    const { input } = phone(['iPhone Microphone', 'Scarlett 2i2 USB', 'AirPods']);
    await input.start();
    expect(input.getState()).toEqual({ status: 'live', device: 'AirPods' });
  });

  it('moves to headphones connected mid-session, and back to the phone when they go', async () => {
    const { input, tracks, present, microphonesChanged } = phone(['iPhone Microphone']);
    const seen = new Set<string>();
    await input.start();
    input.subscribe(() => seen.add(input.getState().status));
    present.push('AirPods');
    microphonesChanged();
    await vi.waitFor(() => expect(input.getState()).toEqual({ status: 'live', device: 'AirPods' }));
    present.pop();
    tracks.at(-1)?.end();
    await vi.waitFor(() => expect(input.getState()).toEqual({ status: 'live', device: 'iPhone Microphone' }));
    expect([...seen]).toEqual(['live']);
  });
});

it('takes a laptop with a touch screen for a computer, and an iPad for a tablet', () => {
  const is = (maxTouchPoints: number, userAgent: string) => isHandheld({ maxTouchPoints, userAgent });
  expect(is(10, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe(false);
  expect(is(5, 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe(true);
  expect(is(0, 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe(false);
  expect(is(5, 'Mozilla/5.0 (Linux; Android 16; Pixel 9)')).toBe(true);
});

it('leaves an Android tablet that calls itself a computer on its default, which follows the headphones', () => {
  const list = mics('Default', 'Speakerphone', 'Headset earpiece', 'Bluetooth headset');
  expect(micAhead(list, false)).toBeUndefined();
  expect(micInstead(list, { deviceId: 'default', label: 'Default' }, false)).toBeUndefined();
});
