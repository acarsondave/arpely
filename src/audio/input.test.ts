import process from 'node:process';
import { describe, expect, it, vi } from 'vitest';
import { InputAnalysis, levelOf, type PitchListener } from './analysis';
import { AudioInput } from './input';
import { FakeTrack, fakeStream, mediaError, setup } from './input.fixture';
import { scriptedEnv } from './scripted';

describe('microphone states', () => {
  it('goes live on the named device and stops cleanly', async () => {
    const { input, track, graphs } = setup({ permission: 'granted' });
    await input.start();
    expect(input.getState()).toEqual({ status: 'live', device: 'USB Audio Interface' });
    await input.stop();
    expect(input.getState()).toEqual({ status: 'off' });
    expect(track.stopped).toBe(true);
    expect(graphs[0]?.closed).toBe(true);
    expect(input.level).toBeNull();
  });

  it('makes the audio context only once the mic is there when no tap opened it', async () => {
    let answer: (s: MediaStream) => void = () => {};
    const mic = new FakeTrack('Built-in');
    const { input, graphs } = setup({ gesture: false, getUserMedia: () => new Promise((done) => (answer = done)) });
    const started = input.start();
    expect(input.getState().status).toBe('starting');
    expect(graphs).toHaveLength(0);
    answer(fakeStream(mic));
    await started;
    expect(input.getState()).toEqual({ status: 'live', device: 'Built-in' });
    expect(graphs).toHaveLength(1);
  });

  it('makes no audio context for a refused mic when no tap opened it', async () => {
    const { input, graphs } = setup({ gesture: false, getUserMedia: () => Promise.reject(mediaError('NotAllowedError')) });
    await input.start();
    expect(input.getState().status).toBe('denied');
    expect(graphs).toHaveLength(0);
  });

  it('turns the mic off when the audio context fails after it was allowed', async () => {
    const mic = new FakeTrack('Built-in');
    const { input } = setup({ gesture: false, getUserMedia: async () => fakeStream(mic), graphError: new Error('No audio device') });
    await input.start();
    expect(mic.stopped).toBe(true);
    expect(input.getState()).toEqual({ status: 'failed', message: 'No audio device' });
  });

  it('turns off a mic allowed after the screen closed, when no tap opened it', async () => {
    let answer: (s: MediaStream) => void = () => {};
    const mic = new FakeTrack('Built-in');
    const { input, graphs } = setup({ gesture: false, getUserMedia: () => new Promise((done) => (answer = done)) });
    const started = input.start();
    await input.stop();
    answer(fakeStream(mic));
    await started;
    expect(mic.stopped).toBe(true);
    expect(graphs).toHaveLength(0);
    expect(input.getState()).toEqual({ status: 'prompt' });
  });

  it.each([
    ['NotAllowedError', 'denied'],
    ['SecurityError', 'denied'],
    ['NotFoundError', 'no-device'],
    ['NotReadableError', 'busy'],
    ['AbortError', 'busy'],
    ['TypeError', 'unavailable'],
  ])('shows %s from the browser as %s and releases the audio context', async (name, status) => {
    const { input, graphs } = setup({ getUserMedia: () => Promise.reject(mediaError(name)) });
    await input.start();
    expect(input.getState().status).toBe(status);
    expect(graphs[0]?.closed).toBe(true);
  });

  it('a blocked mic leaves no unhandled rejection when the closed context refuses the pending resume', async () => {
    // WebKit rejects a resume that the session's own close overtakes ("AudioDestinationNode is not initialized").
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => void unhandled.push(reason);
    process.on('unhandledRejection', onUnhandled);
    try {
      const { input } = setup({ getUserMedia: () => Promise.reject(mediaError('NotAllowedError')), resumeError: mediaError('InvalidStateError') });
      await input.start();
      await new Promise((r) => setTimeout(r, 0));
      expect(input.getState().status).toBe('denied');
      expect(unhandled).toEqual([]);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });

  it('fails and lets go of the mic when it is granted but the audio context will not resume', async () => {
    // The companion of the case above: here the resume's refusal is the outcome, so it has to be awaited, not dropped.
    const { input, track, graphs } = setup({ permission: 'granted', resumeError: Object.assign(new Error('The audio was interrupted'), { name: 'InvalidStateError' }) });
    await input.start();
    expect(input.getState()).toEqual({ status: 'failed', message: 'The audio was interrupted' });
    expect(track.stopped).toBe(true);
    expect(graphs[0]?.closed).toBe(true);
  });

  it('keeps the browser message for failures it cannot name', async () => {
    const { input } = setup({ getUserMedia: () => Promise.reject(new Error('Device setup failed')) });
    await input.start();
    expect(input.getState()).toEqual({ status: 'failed', message: 'Device setup failed' });
  });

  it('says unavailable when the browser cannot record at all, without asking', async () => {
    const getUserMedia = vi.fn();
    const { input } = setup({ supported: false, getUserMedia });
    await input.start();
    expect(input.getState()).toEqual({ status: 'unavailable' });
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('treats a stream with no audio track as no device', async () => {
    const { input } = setup({ getUserMedia: async () => fakeStream(null) });
    await input.start();
    expect(input.getState()).toEqual({ status: 'no-device' });
  });

  it('reports a device unplugged mid-session and lets go of the audio context', async () => {
    const { input, track, graphs } = setup();
    await input.start();
    track.unplug();
    await vi.waitFor(() => expect(input.getState()).toEqual({ status: 'device-lost' }));
    expect(graphs[0]?.closed).toBe(true);
  });

  it('stays device-lost when the mic is unplugged while the capture is still connecting', async () => {
    let connected: () => void = () => undefined;
    const { input, track, graphs } = setup({ permission: 'granted', connect: () => new Promise((r) => (connected = r)) });
    const starting = input.start();
    await vi.waitFor(() => expect(graphs[0]?.onBlock).toBeDefined());
    track.unplug();
    await vi.waitFor(() => expect(input.getState()).toEqual({ status: 'device-lost' }));
    connected();
    await starting;
    expect(input.getState()).toEqual({ status: 'device-lost' });
  });

  it('does not come back to life when stopped while the permission prompt is still open', async () => {
    let grant: (s: MediaStream) => void = () => undefined;
    const track = new FakeTrack('Mic');
    const { input } = setup({ getUserMedia: () => new Promise((r) => (grant = r)) });
    const starting = input.start();
    expect(input.getState()).toEqual({ status: 'starting', allowed: false });
    await input.stop();
    grant(fakeStream(track));
    await starting;
    expect(input.getState()).toEqual({ status: 'prompt' });
    expect(track.stopped).toBe(true);
  });

  it('resumes the audio context when the tab comes back after the browser suspended it', async () => {
    const { input, graphs, returnToTab } = setup();
    await input.start();
    const graph = graphs[0];
    if (!graph) throw new Error('no graph');
    graph.running = false;
    returnToTab();
    await vi.waitFor(() => expect(graph.running).toBe(true));
    expect(input.getState().status).toBe('live');
  });

  it('empties the meter and fails loudly when the OS takes the audio in front and it will not resume', async () => {
    const { input, graphs } = setup();
    await input.start();
    const graph = graphs[0];
    if (!graph) throw new Error('no graph');
    graph.onBlock?.(new Float32Array(128).fill(0.1), 0);
    expect(input.level).toBeGreaterThan(0);
    graph.resumeError = Object.assign(new Error('The audio was interrupted'), { name: 'InvalidStateError' });
    graph.stop?.();
    expect(input.level).toBe(0);
    await vi.waitFor(() => expect(input.getState()).toEqual({ status: 'failed', message: 'The audio was interrupted' }));
    expect(graph.closed).toBe(true);
  });

  it('waits for the return to the page when iOS stops the audio just before the page hides', async () => {
    const { input, graphs, page, returnToTab } = setup();
    await input.start();
    const graph = graphs[0];
    if (!graph) throw new Error('no graph');
    graph.resumeError = Object.assign(new Error('The audio was interrupted'), { name: 'InvalidStateError' });
    graph.stop?.();
    page.visible = false;
    await new Promise((done) => setTimeout(done, 10));
    expect(input.getState().status).toBe('live');
    expect(graph.closed).toBe(false);
    graph.resumeError = undefined;
    page.visible = true;
    returnToTab();
    await vi.waitFor(() => expect(graph.running).toBe(true));
    expect(input.getState().status).toBe('live');
  });

  describe('iOS interruptions that never hide the page', () => {
    const interrupted = () => Object.assign(new Error('The audio was interrupted'), { name: 'InvalidStateError' });
    /** The first request is the session's; each later one hands out a fresh track. */
    function reacquiring() {
      const tracks = [new FakeTrack('iPhone Microphone')];
      const getUserMedia = vi.fn(async () => {
        if (getUserMedia.mock.calls.length > 1) tracks.push(new FakeTrack('iPhone Microphone'));
        return fakeStream(tracks.at(-1) ?? null);
      });
      return { tracks, getUserMedia, ...setup({ getUserMedia }) };
    }

    it('waits out Siri holding the audio, then resumes as the context leaves interrupted', async () => {
      const { input, graphs } = setup();
      await input.start();
      const graph = graphs[0];
      if (!graph) throw new Error('no graph');
      graph.held = true;
      graph.resumeError = interrupted();
      graph.stop?.();
      await new Promise((done) => setTimeout(done, 10));
      expect(input.getState().status).toBe('live');
      expect(graph.closed).toBe(false);
      // Siri closes: WebKit moves the context to suspended, a state change the session hears.
      graph.held = false;
      graph.resumeError = undefined;
      graph.stop?.();
      await vi.waitFor(() => expect(graph.running).toBe(true));
      expect(input.getState().status).toBe('live');
    });

    it('asks for the mic again when the track stays muted in front, without the page ever hiding', async () => {
      const { input, graphs, tracks, getUserMedia } = reacquiring();
      await input.start();
      tracks[0]?.mute();
      await vi.waitFor(() => expect(graphs[0]?.swapped).toHaveLength(1));
      expect(getUserMedia).toHaveBeenLastCalledWith({ audio: expect.objectContaining({ deviceId: { exact: 'iPhone Microphone' } }) });
      expect(tracks[0]?.stopped).toBe(true);
      expect(tracks[1]?.stopped).toBe(false);
      expect(input.getState()).toEqual({ status: 'live', device: 'iPhone Microphone' });
    });

    it('picks the mic back up when iOS ends its track, and again on refocus if the new one died too', async () => {
      const { input, graphs, tracks, returnToTab } = reacquiring();
      await input.start();
      const first = tracks[0];
      if (!first) throw new Error('no track');
      first.end();
      await vi.waitFor(() => expect(graphs[0]?.swapped).toHaveLength(1));
      expect(input.getState().status).toBe('live');
      // A track found dead on the way back is replaced too.
      const second = tracks[1];
      if (!second) throw new Error('no fresh track');
      second.readyState = 'ended';
      returnToTab();
      await vi.waitFor(() => expect(graphs[0]?.swapped).toHaveLength(2));
      expect(second.stopped).toBe(true);
    });

    it('keeps asking while Siri still holds the mic, instead of calling it lost', async () => {
      const { input, graphs, tracks, getUserMedia } = reacquiring();
      const busy = Object.assign(new Error('Could not start audio source'), { name: 'NotReadableError' });
      await input.start();
      getUserMedia.mockRejectedValueOnce(busy).mockRejectedValueOnce(busy);
      tracks[0]?.end();
      await vi.waitFor(() => expect(graphs[0]?.swapped).toHaveLength(1));
      expect(getUserMedia).toHaveBeenCalledTimes(4);
      expect(input.getState().status).toBe('live');
    });

    it('keeps one count across a refocus during the pause between tries', async () => {
      const pauses: (() => void)[] = [];
      const wait = () => new Promise<void>((done) => pauses.push(done));
      const busy = Object.assign(new Error('Could not start audio source'), { name: 'NotReadableError' });
      const tracks = [new FakeTrack('iPhone Microphone')];
      const getUserMedia = vi.fn(async () => (getUserMedia.mock.calls.length > 1 ? Promise.reject(busy) : fakeStream(tracks[0] ?? null)));
      const { input, returnToTab } = setup({ getUserMedia, wait });
      await input.start();
      tracks[0]?.end();
      await vi.waitFor(() => expect(pauses).toHaveLength(1));
      returnToTab();
      await new Promise((done) => setTimeout(done, 10));
      expect(getUserMedia).toHaveBeenCalledTimes(2);
      while (input.getState().status === 'live') {
        await vi.waitFor(() => expect(pauses.length > 0 || input.getState().status !== 'live').toBe(true));
        pauses.shift()?.();
        await new Promise((done) => setTimeout(done, 0));
      }
      expect(input.getState().status).toBe('busy');
      // The start, then the chain's eight tries and no more.
      expect(getUserMedia).toHaveBeenCalledTimes(9);
    });

    it('asks again when the fresh track arrives muted, and shows a refusal that never lets go', async () => {
      const { input, graphs, tracks, getUserMedia } = reacquiring();
      await input.start();
      getUserMedia.mockImplementationOnce(async () => {
        const t = new FakeTrack('iPhone Microphone');
        t.muted = true;
        tracks.push(t);
        return fakeStream(t);
      });
      tracks[0]?.mute();
      await vi.waitFor(() => expect(graphs[0]?.swapped).toHaveLength(2));
      expect(input.getState().status).toBe('live');
      getUserMedia.mockRejectedValue(Object.assign(new Error('in use'), { name: 'NotReadableError' }));
      tracks.at(-1)?.end();
      await vi.waitFor(() => expect(input.getState().status).toBe('busy'));
    });
  });

  it('says allowed only while the browser will not ask again', async () => {
    // Allowed and idle is off; a start from there carries allowed, so nothing blinks to "not allowed".
    const granted = setup({ permission: 'granted' });
    await granted.input.checkPermission();
    expect(granted.input.getState()).toEqual({ status: 'off' });
    const starting = granted.input.start();
    expect(granted.input.getState()).toEqual({ status: 'starting', allowed: true });
    await starting;
    await granted.input.stop();
    expect(granted.input.getState()).toEqual({ status: 'off' });
    // Safari and Firefox allow one session: stopped, the browser will ask again.
    const once = setup({ permission: 'prompt' });
    await once.input.start();
    expect(once.input.getState().status).toBe('live');
    await once.input.stop();
    expect(once.input.getState()).toEqual({ status: 'prompt' });
  });

  it('reads the permission without prompting', async () => {
    const denied = setup({ permission: 'denied' });
    await denied.input.checkPermission();
    expect(denied.input.getState()).toEqual({ status: 'denied' });
    const granted = setup({ permission: 'granted' });
    await granted.input.checkPermission();
    expect(granted.input.getState()).toEqual({ status: 'off' });
  });

  it('feeds the level meter from the live input', async () => {
    const { input, graphs } = setup();
    await input.start();
    graphs[0]?.onBlock?.(new Float32Array(512).fill(0.25), 0);
    expect(input.level).toBeGreaterThan(0.5);
    graphs[0]?.onBlock?.(new Float32Array(512), 0);
    expect(input.level).toBe(0);
  });
});

/** A pure tone in input-sized blocks, as the worklet delivers it. */
function sineBlocks(hz: number, seconds: number, sampleRate = 48000, size = 512) {
  const blocks: Float32Array[] = [];
  for (let start = 0; start < seconds * sampleRate; start += size) {
    blocks.push(Float32Array.from({ length: size }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * (start + i)) / sampleRate)));
  }
  return blocks;
}

describe('restarts and device switches', () => {
  it.each([true, false])('keeps the newer session when an overtaken start fails late (tapped: %s)', async (gesture) => {
    let refuseFirst: (e: Error) => void = () => undefined;
    const track = new FakeTrack('USB Audio Interface');
    const calls: number[] = [];
    const { input, graphs } = setup({
      gesture,
      getUserMedia: () => {
        calls.push(calls.length);
        return calls.length === 1 ? new Promise((_, reject) => (refuseFirst = reject)) : Promise.resolve(fakeStream(track));
      },
    });
    const first = input.start();
    await input.stop();
    await input.start();
    expect(input.getState().status).toBe('live');
    refuseFirst(mediaError('NotAllowedError'));
    await first;
    expect(input.getState()).toEqual({ status: 'live', device: 'USB Audio Interface' });
    expect(graphs.map((g) => g.closed)).toEqual(gesture ? [true, false] : [false]);
    expect(track.stopped).toBe(false);
  });

  it('releases the stream of an overtaken start that succeeds late, without touching the newer one', async () => {
    let grantFirst: (s: MediaStream) => void = () => undefined;
    const late = new FakeTrack('Old mic');
    const current = new FakeTrack('USB Audio Interface');
    let n = 0;
    const { input, graphs } = setup({
      getUserMedia: () => (++n === 1 ? new Promise((r) => (grantFirst = r)) : Promise.resolve(fakeStream(current))),
    });
    const first = input.start();
    await input.stop();
    await input.start();
    grantFirst(fakeStream(late));
    await first;
    expect(late.stopped).toBe(true);
    expect(current.stopped).toBe(false);
    expect(graphs[1]?.closed).toBe(false);
    expect(input.getState()).toEqual({ status: 'live', device: 'USB Audio Interface' });
  });

  it('opens the new device inside the tap that picked it, then closes the old one', async () => {
    const { input, graphs } = setup();
    await input.start('built-in');
    const switching = input.switchDevice('usb');
    // iOS only lets an AudioContext start from the gesture itself, before anything is awaited.
    expect(graphs).toHaveLength(2);
    await switching;
    expect(graphs[0]?.closed).toBe(true);
    expect(input.getState().status).toBe('live');
  });

  it('stops pitch frames for a listener that unsubscribed after a restart', async () => {
    const { input, graphs } = setup();
    const listener = vi.fn<PitchListener>();
    await input.start();
    const unsubscribe = input.onPitch(listener);
    await input.stop();
    await input.start();
    unsubscribe();
    sineBlocks(110, 0.5).forEach((b) => graphs[1]?.onBlock?.(b, 0));
    expect(listener).not.toHaveBeenCalled();
  });

  it('keeps delivering pitch frames to a listener across a restart', async () => {
    const { input, graphs } = setup();
    const listener = vi.fn<PitchListener>();
    input.onPitch(listener);
    await input.start();
    await input.stop();
    await input.start();
    sineBlocks(110, 0.5).forEach((b) => graphs[1]?.onBlock?.(b, 0));
    expect(listener).toHaveBeenCalled();
  });
});

describe('pitch from the input', () => {
  it('hears an open A string (110 Hz) through ear-engine', () => {
    const heard: (number | null)[] = [];
    const analysis = new InputAnalysis(48000, new Set<PitchListener>([(f) => heard.push(f.hz)]));
    sineBlocks(110, 1).forEach((b, i) => analysis.push(b, (i * b.length) / 48000));
    const pitched = heard.filter((hz): hz is number => hz !== null);
    expect(pitched.length).toBeGreaterThan(10);
    expect(pitched.at(-1)).toBeGreaterThan(109);
    expect(pitched.at(-1)).toBeLessThan(111);
  });
});

describe('input level', () => {
  it('reads silence as empty and full scale as full', () => {
    expect(levelOf(new Float32Array(512))).toBe(0);
    expect(levelOf(new Float32Array(512).fill(1))).toBe(1);
  });

  it('still moves the meter for quiet playing around -40 dBFS', () => {
    const level = levelOf(new Float32Array(512).fill(0.01));
    expect(level).toBeGreaterThan(0.2);
    expect(level).toBeLessThan(0.5);
  });

  it('holds a scripted input live on its device at its level', async () => {
    const input = new AudioInput(scriptedEnv({ device: 'MacBook Pro Mic', level: 9 / 16 }));
    await input.start();
    expect(input.getState()).toEqual({ status: 'live', device: 'MacBook Pro Mic' });
    // The fixture's meters quantise to sixteenths (browser.ts useInputLevel), so the level must land on 9.
    expect(Math.round((input.level ?? 0) * 16)).toBe(9);
  });
});
