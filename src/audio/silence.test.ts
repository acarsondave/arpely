import { describe, expect, it, vi } from 'vitest';
import { FakeTrack, fakeStream, mediaError, setup } from './input.fixture';

const MAC = 'MacBook Pro Microphone (Built-in)';
const AIRPODS = 'AirPods (Bluetooth)';
const settled = () => new Promise((done) => setTimeout(done, 0));

/** A Mac with a headset as its default. `refuse`: these ids don't open; `end`: a refused request also ends the running track. */
function mac(opts: { labels?: string[]; refuse?: string[]; end?: boolean } = {}) {
  const present = [...(opts.labels ?? [AIRPODS, MAC])];
  const refuse = new Set(opts.refuse);
  const tracks: FakeTrack[] = [];
  const asked: (string | undefined)[] = [];
  const getUserMedia = async (c: MediaStreamConstraints) => {
    const want = ((c.audio as MediaTrackConstraints).deviceId as { exact: string } | undefined)?.exact;
    asked.push(want);
    if (asked.length > 60) throw new Error('asked without end');
    const id = want ?? (present[0] as string);
    if (refuse.has(id)) {
      if (opts.end) tracks.at(-1)?.end();
      throw mediaError('NotReadableError');
    }
    const track = new FakeTrack(id);
    tracks.push(track);
    return fakeStream(track);
  };
  const made = setup({ getUserMedia, microphones: async () => present.map((label) => ({ deviceId: label, label })) });
  /** Plays `seconds` of one sample value into the running graph, from context time `at`. */
  const play = async (value: number, seconds: number, at = 0) => {
    const block = new Float32Array(4800).fill(value);
    for (let t = 0; t < seconds; t += 0.1) made.graphs.at(-1)?.onBlock?.(block, at + t);
    await settled();
  };
  const device = () => (made.input.getState() as { device?: string }).device;
  return { present, refuse, tracks, asked, play, device, ...made };
}

describe('the device’s own mic gives no sound', () => {
  it('goes back to the headset, says so, and leaves it alone from then on', async () => {
    const { input, tracks, asked, play, device, microphonesChanged } = mac();
    await input.start();
    expect(device()).toBe(MAC);
    await play(0, 1.9);
    expect(device()).toBe(MAC);
    await play(0, 1, 1.9);
    expect(device()).toBe(AIRPODS);
    expect(input.micInfo()?.insteadOf).toBeUndefined();
    expect(tracks.map((t) => t.stopped)).toEqual([true, true, false]);
    microphonesChanged();
    await play(0, 5, 3);
    await input.stop();
    await input.start();
    expect(device()).toBe(AIRPODS);
    expect(asked).toEqual([undefined, MAC, undefined, undefined]);
  });

  it('also when a later start went straight to it', async () => {
    const { input, asked, play, device } = mac();
    await input.start();
    await play(0.01, 0.5);
    await input.stop();
    await input.start();
    expect(asked.at(-1)).toBe(MAC);
    await play(0, 3);
    expect(device()).toBe(AIRPODS);
  });

  it('also when headphones took over mid-session, whose last blocks still arrive after the move', async () => {
    const { input, tracks, present, play, device } = mac({ labels: [MAC] });
    await input.start();
    await play(0.01, 1);
    present.unshift(AIRPODS);
    const first = tracks[0] as FakeTrack;
    first.label = AIRPODS;
    first.dispatchEvent(new Event('configurationchange'));
    await vi.waitFor(() => expect(tracks).toHaveLength(2));
    await play(0.01, 0.1);
    await play(0, 3, 0.1);
    expect(device()).toBe(AIRPODS);
  });

  it('stays on a mic that has made any sound, however faint, and on one the player or the browser chose', async () => {
    const quiet = mac();
    await quiet.input.start();
    await quiet.play(1e-7, 0.5);
    await quiet.play(0, 30, 0.5);
    expect(quiet.device()).toBe(MAC);
    const picked = mac();
    await picked.input.start(MAC);
    await picked.play(0, 30);
    expect(picked.asked).toEqual([MAC]);
    const only = mac({ labels: [MAC, AIRPODS] });
    await only.input.start();
    await only.play(0, 30);
    expect(only.asked).toEqual([undefined]);
  });

  it('doesn’t count the zeros while Siri or a call has the mic muted', async () => {
    const { input, tracks, play, device } = mac();
    await input.start();
    const own = tracks.at(-1) as FakeTrack;
    own.muted = true;
    await play(0, 10);
    own.muted = false;
    await play(0, 1.5, 10);
    expect(device()).toBe(MAC);
    await play(0, 1, 11.5);
    expect(device()).toBe(AIRPODS);
  });

  it('tries the computer’s other mic before settling for the headset', async () => {
    const [jack, array] = ['Microphone (Realtek(R) Audio)', 'Microphone Array (Realtek(R) Audio)'];
    const works = mac({ labels: [AIRPODS, jack, array] });
    await works.input.start();
    expect(works.device()).toBe(jack);
    await works.play(0, 3);
    await works.play(0.01, 1, 3);
    expect(works.device()).toBe(array);
    const dead = mac({ labels: [AIRPODS, jack, array] });
    await dead.input.start();
    await dead.play(0, 3);
    await dead.play(0, 3, 3);
    dead.microphonesChanged();
    await dead.play(0, 3, 6);
    expect(dead.device()).toBe(AIRPODS);
    expect(dead.asked).toEqual([undefined, jack, undefined, array, undefined]);
  });

  it.each([MAC, 'Scarlett 2i2 USB'])('still goes back to a mic the player picks after that, when headphones take it over: %s', async (pick) => {
    const { input, tracks, play, device } = mac({ labels: [AIRPODS, MAC, 'Scarlett 2i2 USB'] });
    await input.start();
    await play(0, 3);
    expect(device()).toBe(AIRPODS);
    await input.switchDevice(pick);
    const track = tracks.at(-1) as FakeTrack;
    track.label = AIRPODS;
    track.dispatchEvent(new Event('configurationchange'));
    await settled();
    expect(device()).toBe(pick);
    expect(tracks.at(-1)).not.toBe(track);
    // Still the player's choice, so its silence is theirs too.
    const before = tracks.length;
    await play(0, 5, 10);
    expect(tracks).toHaveLength(before);
  });

  it('never blames its own mic’s silence on headphones that take over the track, and starts over after a call', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const taken = mac();
    await taken.input.start();
    await taken.play(0, 1);
    taken.refuse.add(MAC);
    (taken.tracks.at(-1) as FakeTrack).label = AIRPODS;
    await taken.play(0, 20, 1);
    expect(taken.asked).toEqual([undefined, MAC]);
    const call = mac();
    await call.input.start();
    await call.play(0, 1.9);
    (call.tracks.at(-1) as FakeTrack).end();
    await settled();
    await call.play(0, 1.9, 1.9);
    expect(call.asked).toEqual([undefined, MAC, MAC]);
    await call.play(0, 1, 3.8);
    expect(call.device()).toBe(AIRPODS);
    warn.mockRestore();
  });

  it('stays, and asks once, when the headset is no longer there to go back to', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { input, asked, refuse, play, device } = mac();
    await input.start();
    refuse.add(AIRPODS);
    await play(0, 20);
    expect(device()).toBe(MAC);
    expect(asked).toEqual([undefined, MAC, undefined]);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it('closes the headset’s mic when the player leaves while it opens', async () => {
    const { input, tracks, play } = mac();
    await input.start();
    const leaving = play(0, 3);
    await input.stop();
    await leaving;
    await settled();
    expect(tracks.every((t) => t.stopped)).toBe(true);
    expect(input.getState().status).not.toBe('live');
  });
});

describe('the device’s own mic refuses', () => {
  it.each([false, true])('stops asking after a few tries (the refusal ends the headset’s track: %s)', async (end) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { input, tracks, asked, present, refuse, device, microphonesChanged } = mac({ labels: [MAC], end });
    await input.start();
    present.unshift(AIRPODS);
    // The running track now carries the headset's sound, and another app holds the Mac's own mic.
    (tracks[0] as FakeTrack).label = AIRPODS;
    refuse.add(MAC);
    for (let i = 0; i < 10; i++) {
      microphonesChanged();
      await settled();
    }
    expect(asked.filter((id) => id === MAC)).toHaveLength(4);
    expect(device()).toBe(AIRPODS);
    warn.mockRestore();
  });
});
