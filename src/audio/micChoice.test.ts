import { describe, expect, it, vi } from 'vitest';
import { browser } from './headset.fixture';
import { isHandheld } from './micChoice';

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

  it('keeps the phone’s mic when the player picked it', async () => {
    const { input, asked, microphonesChanged } = phone(PHONE);
    await input.start('iPhone Microphone');
    microphonesChanged();
    await new Promise((done) => setTimeout(done, 0));
    expect(input.getState()).toEqual({ status: 'live', device: 'iPhone Microphone' });
    expect(asked).toHaveLength(1);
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
