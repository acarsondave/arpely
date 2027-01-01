import type { Microphone } from './headset';
import { AudioInput, type AudioEnv, type AudioGraph, type Permission } from './input';
import { FakeTrack, fakeStream, mediaError } from './track.fixture';

export { FakeTrack, fakeStream, mediaError };

export function setup(opts: { supported?: boolean; gesture?: boolean; permission?: Permission; getUserMedia?: (c: MediaStreamConstraints) => Promise<MediaStream>; microphones?: () => Promise<Microphone[]>; handheld?: boolean; connect?: () => Promise<void>; wait?: () => Promise<void>; resumeError?: Error; graphError?: Error } = {}) {
  const track = new FakeTrack('USB Audio Interface');
  const graphs: { closed: boolean; running: boolean; held?: boolean; swapped: MediaStream[]; resumeError?: Error; onBlock?: (b: Float32Array, at: number) => void; stop?: () => void }[] = [];
  let visible: (() => void) | null = null;
  const page = { visible: true };
  let changed: (() => void) | null = null;
  const env: AudioEnv = {
    visible: () => page.visible,
    wait: opts.wait ?? (async () => {}),
    supported: opts.supported ?? true,
    devices: {
      list: opts.microphones ?? (async () => []),
      onChange: (listener) => {
        changed = listener;
        return () => void (changed = null);
      },
      handheld: opts.handheld ?? false,
    },
    gesture: () => opts.gesture ?? true,
    permission: async () => opts.permission ?? 'prompt',
    getUserMedia: opts.getUserMedia ?? (async () => (track.gone ? Promise.reject(mediaError('NotFoundError')) : fakeStream(track))),
    createGraph(): AudioGraph {
      if (opts.graphError) throw opts.graphError;
      const g: (typeof graphs)[number] = { closed: false, running: false, swapped: [], resumeError: opts.resumeError };
      graphs.push(g);
      return {
        sampleRate: 48000,
        get running() {
          return g.running;
        },
        get held() {
          return !!g.held;
        },
        resume: async () => {
          if (g.resumeError) throw g.resumeError;
          g.running = true;
        },
        onStopped(listener) {
          g.stop = () => {
            g.running = false;
            listener();
          };
          return () => {
            g.stop = undefined;
          };
        },
        connect: async (_s, onBlock) => {
          g.onBlock = onBlock;
          await opts.connect?.();
        },
        swap: (s) => void g.swapped.push(s),
        now: () => 0,
        click: () => () => {},
        drum: () => () => {},
        latency: () => null,
        close: async () => {
          g.closed = true;
          g.running = false;
        },
      };
    },
    onVisible(listener) {
      visible = listener;
      return () => {
        visible = null;
      };
    },
  };
  return { input: new AudioInput(env), track, graphs, page, returnToTab: () => visible?.(), microphonesChanged: () => changed?.() };
}
