import { describe, expect, it, vi } from 'vitest';
import { ownMicAhead, ownMicInstead } from './headset';
import { FakeTrack, fakeStream, mediaError, setup } from './input.fixture';

/** Microphones as a browser lists them; the label doubles as the id, except for Chrome's "default". */
const mics = (...labels: string[]) => labels.map((label) => ({ deviceId: label.startsWith('Default') ? 'default' : label, label }));
const IPHONE = ['iPhone Microphone', 'Dave’s AirPods Pro'];

/** A browser with these microphones, the first one its default. Returns every id it was asked for. */
function browser(labels: string[], opts: Parameters<typeof setup>[0] = {}) {
  const present = [...labels];
  const tracks: FakeTrack[] = [];
  const asked: unknown[] = [];
  const getUserMedia = async (c: MediaStreamConstraints) => {
    const want = (c.audio as MediaTrackConstraints).deviceId as { exact?: string } | undefined;
    asked.push(want);
    // Like Chrome, which passes over an `ideal` id for its own choice.
    if (want?.exact && !present.includes(want.exact)) throw mediaError('OverconstrainedError');
    const id = want?.exact ?? present[0];
    if (!id) throw mediaError('NotFoundError');
    const track = new FakeTrack(id);
    tracks.push(track);
    return fakeStream(track);
  };
  return { present, tracks, asked, ...setup({ getUserMedia, microphones: async () => mics(...present), handheld: true, ...opts }) };
}

describe('wireless headphones and the mic', () => {
  it('uses the phone’s own mic when the headset is the default, and turns the headset’s off', async () => {
    const { input, tracks, graphs } = browser([...IPHONE].reverse());
    const seen: string[] = [];
    input.subscribe(() => seen.push(input.getState().status));
    await input.start();
    expect(input.getState()).toEqual({ status: 'live', device: 'iPhone Microphone' });
    expect(input.micInfo()?.insteadOf).toBe('Dave’s AirPods Pro');
    expect(tracks.map((t) => t.stopped)).toEqual([true, false]);
    // One start, as far as any screen can tell.
    expect(seen).toEqual(['starting', 'live']);
    expect(graphs).toHaveLength(1);
  });

  it('goes straight to the phone’s own mic the next time, so the headphones never enter call mode', async () => {
    const { input, asked } = browser([...IPHONE].reverse());
    await input.start();
    await input.stop();
    asked.length = 0;
    await input.start();
    expect(asked).toEqual([{ exact: 'iPhone Microphone' }]);
  });

  it('keeps a headset the player picked, but not one that opened because the picked mic is gone', async () => {
    const picked = browser(IPHONE);
    await picked.input.start('Dave’s AirPods Pro');
    picked.microphonesChanged();
    await new Promise((done) => setTimeout(done, 0));
    expect(picked.input.getState()).toEqual({ status: 'live', device: 'Dave’s AirPods Pro' });
    expect(picked.asked).toHaveLength(1);
    const gone = browser([...IPHONE].reverse());
    await gone.input.start('USB Audio Interface');
    expect(gone.input.getState()).toEqual({ status: 'live', device: 'iPhone Microphone' });
  });

  it('moves back when headphones connected mid-session take over the running track, and asks for the same mic after a call', async () => {
    const { input, tracks, graphs, asked, present, microphonesChanged } = browser(['iPhone Microphone']);
    const seen = new Set<string>();
    await input.start();
    input.subscribe(() => seen.add(input.getState().status));
    // Safari keeps the track and changes what it is.
    present.unshift('Dave’s AirPods Pro');
    const first = tracks[0] as FakeTrack;
    first.label = 'Dave’s AirPods Pro';
    first.dispatchEvent(new Event('configurationchange'));
    microphonesChanged();
    await vi.waitFor(() => expect(graphs[0]?.swapped).toHaveLength(1));
    expect(input.getState()).toEqual({ status: 'live', device: 'iPhone Microphone' });
    expect(first.stopped).toBe(true);
    expect([...seen]).toEqual(['live']);
    tracks.at(-1)?.end();
    await vi.waitFor(() => expect(graphs[0]?.swapped).toHaveLength(2));
    expect(asked.at(-1)).toEqual({ exact: 'iPhone Microphone' });
  });

  it('gives up after a few moves when the phone keeps handing the sound back', async () => {
    const { input, tracks, asked, present } = browser(['iPhone Microphone']);
    await input.start();
    present.push('AirPods');
    for (let i = 0; i < 10; i++) {
      const track = tracks.at(-1) as FakeTrack;
      track.label = 'AirPods';
      track.dispatchEvent(new Event('configurationchange'));
      await new Promise((done) => setTimeout(done, 0));
    }
    expect(asked).toHaveLength(5);
    expect(input.getState().status).toBe('live');
  });

  it('stays on the headset when there is no other mic, or the other one won’t open', async () => {
    const alone = browser(['AirPods']);
    await alone.input.start();
    expect(alone.input.getState()).toEqual({ status: 'live', device: 'AirPods' });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const headset = new FakeTrack('AirPods');
    const getUserMedia = async (c: MediaStreamConstraints) => ((c.audio as MediaTrackConstraints).deviceId ? Promise.reject(mediaError('NotReadableError')) : fakeStream(headset));
    const busy = browser(IPHONE, { getUserMedia });
    await busy.input.start();
    expect(busy.input.getState()).toEqual({ status: 'live', device: 'AirPods' });
    expect(headset.stopped).toBe(false);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it('falls back to the headset when another app takes the device’s own mic between two starts', async () => {
    let held = false;
    const getUserMedia = async (c: MediaStreamConstraints) => {
      const id = ((c.audio as MediaTrackConstraints).deviceId as { exact: string } | undefined)?.exact ?? 'AirPods';
      if (held && id !== 'AirPods') throw mediaError('NotReadableError');
      return fakeStream(new FakeTrack(id));
    };
    const { input } = browser(IPHONE, { getUserMedia });
    await input.start();
    await input.stop();
    held = true;
    await input.start();
    expect(input.getState()).toEqual({ status: 'live', device: 'AirPods' });
  });

  it('names the mic the sound really comes from when it can’t move back', async () => {
    const { input, tracks, present } = browser(['iPhone Microphone']);
    await input.start();
    present.splice(0, 1, 'AirPods');
    const track = tracks[0] as FakeTrack;
    track.label = 'AirPods';
    track.dispatchEvent(new Event('configurationchange'));
    await vi.waitFor(() => expect(input.getState()).toEqual({ status: 'live', device: 'AirPods' }));
  });

  it('asks again when the phone’s own mic arrives muted, as it does during Siri', async () => {
    const tracks: FakeTrack[] = [];
    const getUserMedia = async (c: MediaStreamConstraints) => {
      const track = new FakeTrack(((c.audio as MediaTrackConstraints).deviceId as { exact: string } | undefined)?.exact ?? 'iPhone Microphone');
      track.muted = tracks.length === 1;
      tracks.push(track);
      return fakeStream(track);
    };
    const { input, graphs } = browser(IPHONE, { getUserMedia, wait: async () => undefined });
    await input.start();
    const track = tracks[0] as FakeTrack;
    track.label = 'AirPods';
    track.dispatchEvent(new Event('configurationchange'));
    await vi.waitFor(() => expect(graphs[0]?.swapped).toHaveLength(2));
    expect(tracks.map((t) => t.stopped)).toEqual([true, true, false]);
  });

  it('moves off headphones that connected while the mic was being asked for again', async () => {
    const waits: (() => void)[] = [];
    const track = new FakeTrack('iPhone Microphone');
    let busy = false;
    const getUserMedia = async () => (busy ? Promise.reject(mediaError('NotReadableError')) : fakeStream(track.stopped || track.muted || track.label === 'AirPods' ? new FakeTrack('iPhone Microphone') : track));
    const { input, graphs } = browser(IPHONE, { getUserMedia, wait: () => new Promise((done) => waits.push(done)) });
    await input.start();
    busy = true;
    track.mute();
    waits.shift()?.();
    await vi.waitFor(() => expect(waits).toHaveLength(1));
    track.label = 'AirPods';
    track.dispatchEvent(new Event('configurationchange'));
    track.muted = false;
    busy = false;
    waits.shift()?.();
    await vi.waitFor(() => expect(graphs[0]?.swapped).toHaveLength(1));
    expect(input.getState()).toEqual({ status: 'live', device: 'iPhone Microphone' });
  });

  it('goes back to the picked mic when headphones take over its track', async () => {
    const { input, tracks, present } = browser(['iPhone Microphone', 'Scarlett 2i2 USB']);
    await input.start('Scarlett 2i2 USB');
    present.push('AirPods');
    const track = tracks[0] as FakeTrack;
    track.label = 'AirPods';
    track.dispatchEvent(new Event('configurationchange'));
    await vi.waitFor(() => expect(tracks).toHaveLength(2));
    expect(input.getState()).toEqual({ status: 'live', device: 'Scarlett 2i2 USB' });
  });

  it('asks for nothing when the screen closes before a later start knows the mics', async () => {
    let list: (m: ReturnType<typeof mics>) => void = () => undefined;
    let slow = false;
    const { input, asked } = browser(['iPhone Microphone'], { microphones: () => (slow ? new Promise((done) => (list = done)) : Promise.resolve(mics(...IPHONE))) });
    await input.start();
    await input.stop();
    slow = true;
    const starting = input.start();
    await input.stop();
    list(mics(...IPHONE));
    await starting;
    expect(asked).toHaveLength(1);
  });

  it('says the mic was lost when asking for the other one ends the headset’s and then fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const headset = new FakeTrack('AirPods');
    const getUserMedia = async (c: MediaStreamConstraints) => {
      if (!(c.audio as MediaTrackConstraints).deviceId) return fakeStream(headset);
      headset.end();
      throw mediaError('NotReadableError');
    };
    const { input } = browser(IPHONE, { getUserMedia });
    await input.start();
    expect(input.getState()).toEqual({ status: 'device-lost' });
    warn.mockRestore();
  });

  it('starts as before when the browser won’t list its microphones', async () => {
    const { input } = browser(['AirPods'], { microphones: () => Promise.reject(new Error('blocked')) });
    await input.start();
    expect(input.getState()).toEqual({ status: 'live', device: 'AirPods' });
  });

  it('turns both mics off when the screen closes during the move', async () => {
    let list: (m: ReturnType<typeof mics>) => void = () => undefined;
    const { input, tracks } = browser([...IPHONE].reverse(), { microphones: () => new Promise((done) => (list = done)) });
    const starting = input.start();
    await vi.waitFor(() => expect(tracks).toHaveLength(1));
    await input.stop();
    list(mics(...IPHONE));
    await starting;
    expect(tracks.map((t) => t.stopped)).toEqual([true]);
    expect(input.getState()).toEqual({ status: 'prompt' });
  });
});

describe('telling a headset from the device’s own mic', () => {
  const MAC = ['MacBook Pro Microphone (Built-in)', 'External Microphone (Built-in)', 'Dave’s iPhone Microphone'];
  it.each<[string, string[], { label: string; sampleRate?: number; deviceId?: string }, boolean, string | undefined]>([
    ['Chrome on a Mac', ['Default - AirPods (Bluetooth)', 'AirPods (Bluetooth)', ...MAC], { deviceId: 'default', label: 'Default - AirPods (Bluetooth)' }, false, MAC[0]],
    ['Chrome after the default moved to the headset', ['Default - AirPods (Bluetooth)', 'AirPods (Bluetooth)', ...MAC], { deviceId: 'default', label: `Default - ${MAC[0]}` }, false, MAC[0]],
    ['a renamed headset, by its call-mode rate', ['iPhone Microphone', 'Dave'], { label: 'Dave', sampleRate: 16000 }, true, 'iPhone Microphone'],
    ['Safari in French', ['Micro de l’iPhone', 'AirPods'], { label: 'AirPods' }, true, 'Micro de l’iPhone'],
    ['Windows', ['Headset (WH-1000XM4 Hands-Free AG Audio)', 'Microphone Array (Realtek(R) Audio)'], { label: 'Headset (WH-1000XM4 Hands-Free AG Audio)' }, false, 'Microphone Array (Realtek(R) Audio)'],
    ['Android, whose default has no name', ['Default', 'Speakerphone', 'Headset earpiece', 'Bluetooth headset'], { deviceId: 'default', label: 'Default' }, true, 'Speakerphone'],
    ['Android with a wire plugged in too', ['Default', 'Speakerphone', 'Wired headset', 'Bluetooth headset'], { deviceId: 'default', label: 'Default' }, true, undefined],
    ['a USB interface', ['Scarlett 2i2 USB (1235:8210)', 'AirPods (Bluetooth)', ...MAC], { label: 'Scarlett 2i2 USB (1235:8210)' }, false, undefined],
    ['a USB interface still recording after headphones became the default', ['Default - AirPods (Bluetooth)', 'AirPods (Bluetooth)', 'Scarlett 2i2 USB (1235:8210)', ...MAC], { deviceId: 'default', label: 'Default - Scarlett 2i2 USB (1235:8210)' }, false, undefined],
    ['an interface behind an unnamed default', ['Default', 'Scarlett 2i2 3rd Gen Analog Stereo', 'AirPods', 'Built-in Audio Analog Stereo'], { deviceId: 'default', label: 'Default' }, false, undefined],
    ['a renamed headset behind a named default, by its rate', ['Default - Dave', 'Dave', ...MAC], { deviceId: 'default', label: 'Default - Dave', sampleRate: 16000 }, false, MAC[0]],
    ['wireless headphones on their cable', ['AirPods Max (05ac:110a)', ...MAC], { label: 'AirPods Max (05ac:110a)' }, false, undefined],
    ['a slow USB webcam', ['HD Webcam (046d:0825)', ...MAC], { label: 'HD Webcam (046d:0825)', sampleRate: 16000 }, false, undefined],
    ['a wired headset', ['External Microphone (Built-in)', ...MAC], { label: 'External Microphone (Built-in)', sampleRate: 44100 }, false, undefined],
    ['a Mac with no mic of its own: an iPhone nearby isn’t it', ['AirPods', 'Dave’s iPhone Microphone'], { label: 'AirPods' }, false, undefined],
    ['its own mic', ['iPhone Microphone', 'AirPods'], { label: 'iPhone Microphone', sampleRate: 16000 }, true, undefined],
  ])('%s', (_name, labels, opened, handheld, own) => {
    expect(ownMicInstead(mics(...labels), { deviceId: opened.label, ...opened }, handheld)?.own).toBe(own);
  });

  it('decides before opening only when nothing else could be the browser’s choice', () => {
    expect(ownMicAhead(mics('Default - AirPods (Bluetooth)', 'AirPods (Bluetooth)', 'MacBook Pro Microphone (Built-in)'), false)).toBe('MacBook Pro Microphone (Built-in)');
    expect(ownMicAhead(mics('AirPods (Bluetooth)', 'MacBook Pro Microphone (Built-in)', 'Scarlett 2i2 USB (1235:8210)'), false)).toBeUndefined();
    expect(ownMicAhead(mics('iPhone Microphone'), true)).toBeUndefined();
    // Before the mic is allowed the names are blank.
    expect(ownMicAhead(mics('', ''), true)).toBeUndefined();
  });
});
