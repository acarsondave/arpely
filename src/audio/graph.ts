/* The browser's audio behind the mic: one context, its capture worklet, the click and the drums. */
import workletUrl from './capture.worklet.ts?worker&url';
import { clickWave } from './click';
import { drumWave } from './drums';
import type { AudioGraph } from './input';
import { inTail } from './tail';

/** Events a browser counts as the user acting, so audio may start. */
const GESTURES = ['pointerup', 'click', 'keydown'] as const;

export function createGraph(): AudioGraph {
  const ctx = new AudioContext({ latencyHint: 'interactive' });
  let source: MediaStreamAudioSourceNode | null = null;
  let node: AudioWorkletNode | null = null;
  let sink: GainNode | null = null;
  const buffers: Record<string, AudioBuffer> = {};
  /** Plays a sound of the app's own at `at`, worked out once and kept under `key`; the returned function takes it back. */
  const sound = (key: string, at: number, wave: () => Float32Array<ArrayBuffer>) => {
    let buffer = buffers[key];
    if (!buffer) {
      const samples = wave();
      buffer = buffers[key] = new AudioBuffer({ length: samples.length, sampleRate: ctx.sampleRate });
      buffer.copyToChannel(samples, 0);
    }
    const played = new AudioBufferSourceNode(ctx, { buffer });
    played.connect(ctx.destination);
    played.start(at);
    return () => played.stop();
  };
  const unhook = () => GESTURES.forEach((type) => removeEventListener(type, again, true));
  // One listener per graph, so repeated resumes don't stack. A refused retry waits for the next gesture.
  const again = () => {
    if (ctx.state === 'running' || ctx.state === 'closed') unhook();
    else ctx.resume().catch(() => {});
  };
  return {
    sampleRate: ctx.sampleRate,
    get running() {
      return ctx.state === 'running';
    },
    // Safari's own state, missing from the spec's AudioContextState.
    get held() {
      return (ctx.state as string) === 'interrupted';
    },
    // Safari before 16.4, opened by a link with no mic yet, leaves the first resume pending until a tap or key asks again.
    resume: () => {
      if (ctx.state !== 'running') GESTURES.forEach((type) => addEventListener(type, again, true));
      return ctx.resume();
    },
    onStopped(listener) {
      // In the background the browser suspends audio on purpose; the tab's return resumes it (onVisible).
      // Closed counts too: the session's own close is ignored by AudioInput, and an OS close fails the resume.
      const handler = () => {
        if (ctx.state !== 'running' && document.visibilityState === 'visible') listener();
      };
      ctx.addEventListener('statechange', handler);
      return () => ctx.removeEventListener('statechange', handler);
    },
    async connect(stream, onBlock) {
      await ctx.audioWorklet.addModule(workletUrl);
      // With the mic granted, Safari may now start audio it refused before.
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      source = ctx.createMediaStreamSource(stream);
      node = new AudioWorkletNode(ctx, 'arpely-capture', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
        channelCount: 1,
        channelCountMode: 'explicit',
      });
      node.port.onmessage = (e: MessageEvent<{ block: Float32Array; at: number }>) => inTail(e.data.at, ctx.currentTime) || onBlock(e.data.block, e.data.at);
      // Older WebKit only runs nodes the destination pulls on, so the node feeds a muted gain into it.
      sink = new GainNode(ctx, { gain: 0 });
      source.connect(node).connect(sink).connect(ctx.destination);
    },
    swap(stream) {
      if (!node) throw new Error('swap before connect');
      source?.disconnect();
      source = ctx.createMediaStreamSource(stream);
      source.connect(node);
    },
    now: () => ctx.currentTime,
    click: (at, accent, tone = 'strum') => sound(`${tone}:${accent}`, at, () => clickWave(ctx.sampleRate, accent, tone)),
    drum: (at, drum) => sound(drum, at, () => drumWave(ctx.sampleRate, drum)),
    latency() {
      // Safari before 17.4 has no outputLatency; a guess would be worse than calibrating.
      if (typeof ctx.outputLatency !== 'number') return null;
      return ctx.outputLatency + ctx.baseLatency;
    },
    async close() {
      unhook();
      node?.port.close();
      source?.disconnect();
      sink?.disconnect();
      if (ctx.state !== 'closed') await ctx.close();
    },
  };
}
