import { InputAnalysis, listen, type BlockListener, type PitchListener } from './analysis';
import type { AudioEnv, AudioGraph } from './inputEnv';
import { idle, messageOf, stateForMediaError, type InputState, type Permission } from './inputState';
import { askMic, betterMic, GONE, idOf, openMic, stopAll, type OpenedMic } from './openMic';
import { describeMic, type MicInfo } from './micInfo';
import { newSession, type Session } from './session';
import { silenceCheck } from './silence';
import { trackName } from './trackName';
import { wake } from './wake';

export type { AudioEnv, AudioGraph } from './inputEnv';
export type { InputState, Permission } from './inputState';

/**
 * How long a muted track may stay muted, in front, before the mic is asked for again. iOS mutes the track for
 * Siri and calls and doesn't always unmute it after, while the page never hid; a brief mute recovers alone.
 */
const MUTE_GRACE_MS = 1500;

/** Requests for the mic, MUTE_GRACE_MS apart, before a refusal shows: Siri can hold it for several seconds. */
const REACQUIRE_TRIES = 8;

/** Tries to leave a headset in one session: past this the phone keeps handing the sound back, or its own mic keeps refusing. */
const MOVES = 4;

/**
 * The microphone as the app sees it: permission, the AudioContext lifecycle, the live level and
 * ear-engine pitch frames. One instance per app (browser.ts).
 */
export class AudioInput {
  private state: InputState = { status: 'prompt' };
  /** The permission as last read. A stop falls back to it: Safari and Firefox can allow one session only. */
  private permission: Permission = 'prompt';
  private readonly listeners = new Set<() => void>();
  private session: Session | null = null;
  /** Shared with every session's analysis, so a subscription outlives restarts and device switches. */
  private readonly pitchListeners = new Set<PitchListener>();
  private readonly stringListeners = new Set<PitchListener>();
  private readonly blockListeners = new Set<BlockListener>();
  /** Bumped by every start and stop, so a slow start that was overtaken can't apply its result. */
  private generation = 0;
  /** A mic has been live since the page loaded, so asking again needs no tap and the microphones have names. */
  private opened = false;
  /** Microphones that gave no sound at all when Arpely chose them, until the page reloads. */
  private readonly silent = new Set<string>();
  private readonly env: AudioEnv;

  constructor(env: AudioEnv) {
    this.env = env;
  }

  getState = (): InputState => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Input level 0-1 while live, null otherwise. Read it per frame; it is not pushed to React. */
  get level(): number | null {
    const session = this.session;
    if (this.state.status !== 'live' || !session?.analysis) return null;
    // A stopped context sends no blocks, so the last one's level would hold the meter up.
    return session.graph.running ? session.analysis.level : 0;
  }

  /** The live context's clock and click, or null while not live: what a timing drill schedules on. */
  get clock(): Pick<AudioGraph, 'sampleRate' | 'now' | 'click' | 'latency'> | null {
    const session = this.session;
    return this.state.status === 'live' && session ? session.graph : null;
  }

  /** The live mic as the diagnostics file names it: rate, device and the processing the browser really applied. */
  micInfo(): MicInfo | null {
    const session = this.session;
    const track = session?.stream?.getAudioTracks()[0];
    if (this.state.status !== 'live' || !session || !track) return null;
    return describeMic(track, session.graph.sampleRate, session.insteadOf);
  }

  /** Reads the permission without prompting, so the UI can say what tapping "Turn on" will do. */
  async checkPermission() {
    if (!this.env.supported) return this.set({ status: 'unavailable' });
    this.permission = await this.env.permission();
    if (this.isRunning()) return;
    this.set(idle(this.permission));
  }

  /** Starts listening. From a click or key press where there is one: without it Safari may hold the audio until the next tap. */
  start(deviceId?: string) {
    if (this.isRunning()) return Promise.resolve();
    return this.open(deviceId);
  }

  /**
   * Moves to another input, or starts the same one over. Must be called from the gesture that picked it: the new AudioContext, and
   * any request that may prompt, are made before anything is awaited, or iOS leaves the context suspended.
   */
  switchDevice(deviceId?: string) {
    const old = this.session;
    this.session = null;
    if (old) void this.release(old);
    return this.open(deviceId);
  }

  /** Stops listening and closes the AudioContext, which also clears the browser's recording indicator. */
  async stop() {
    const generation = ++this.generation;
    const old = this.session;
    this.session = null;
    this.set(idle(this.permission));
    if (old) await this.release(old);
    // Going live may have changed it (Chrome remembers a grant; Safari and Firefox ask again next time).
    if (!this.env.supported) return;
    const permission = await this.env.permission();
    if (generation !== this.generation) return;
    this.permission = permission;
    this.set(idle(permission));
  }

  /** ear-engine pitch frames while live. Frames are reused: copy what you keep. Returns the unsubscribe. */
  onPitch(listener: PitchListener) {
    return listen(this.pitchListeners, listener);
  }

  /** The same frames for one plucked string, followed from the pluck to the end of its ring: what a tuner needs. */
  onString(listener: PitchListener) {
    return listen(this.stringListeners, listener);
  }

  /** Raw input blocks while live, with their sample rate. Blocks are reused: copy what you keep. */
  onBlock(listener: BlockListener) {
    return listen(this.blockListeners, listener);
  }

  private async open(deviceId: string | undefined) {
    if (!this.env.supported) return this.set({ status: 'unavailable' });
    const generation = ++this.generation;
    const s = this.state.status;
    const allowed = s === 'off' || s === 'live' || (this.state.status === 'starting' && this.state.allowed);
    this.set({ status: 'starting', allowed });
    const current = () => generation === this.generation;

    const ask = () => openMic(this.env, deviceId, allowed || this.opened, this.silent, current);

    // Opened by a link or a reload, not a tap: there's no gesture to spend, so the mic comes first. The browser's first
    // context blocks the page for about 0.3s, which would freeze the first paint for a mic that may be refused.
    let early: OpenedMic | null = null;
    if (!this.env.gesture()) {
      try {
        early = await ask();
      } catch (err) {
        if (current()) this.set(stateForMediaError(err));
        return;
      }
      if (!current()) return stopAll(early.stream);
    }

    // Created synchronously, inside the caller's gesture when there is one.
    let graph: AudioGraph;
    try {
      graph = this.env.createGraph();
    } catch (err) {
      stopAll(early?.stream);
      return this.set({ status: 'failed', message: messageOf(err) });
    }
    const session = newSession(generation, graph, deviceId);
    this.session = session;
    const resumed = graph.resume();
    // Observed now, awaited after connect. If the mic fails first, the close rejects this and that failure is shown.
    resumed.catch(() => {});
    /** Releases this session and reports the outcome, unless a newer start or a stop took over. */
    const fail = async (state: InputState) => {
      await this.release(session);
      if (current()) this.set(state);
    };

    let mic: OpenedMic;
    try {
      mic = early ?? (await ask());
      ({ stream: session.stream, insteadOf: session.insteadOf, ours: session.ours } = mic);
    } catch (err) {
      return fail(stateForMediaError(err));
    }
    if (!current()) return this.release(session);

    const track = session.stream.getAudioTracks()[0];
    if (!track) return fail({ status: 'no-device' });
    // Asking for the other mic can end this one and still fail; nothing was listening for that yet.
    if (track.readyState === 'ended') return fail({ status: 'device-lost' });
    this.watchTrack(session, track);
    if (mic.unproven) session.check = silenceCheck(track, graph.now());

    const analysis = new InputAnalysis(graph.sampleRate, this.pitchListeners, this.blockListeners, this.stringListeners);
    session.analysis = analysis;
    try {
      await graph.connect(session.stream, (block, at) => {
        analysis.push(block, at);
        const verdict = session.check?.(block, at);
        if (verdict === 'settled') session.check = null;
        if (verdict === 'silent') void this.leaveSilent(session);
      });
      await resumed;
    } catch (err) {
      return fail({ status: 'failed', message: messageOf(err) });
    }
    if (!current()) return this.release(session);
    // Unplugged while connecting: the track's ended handler already let go of the session and said so.
    if (this.session !== session) return;

    const watches = [this.env.onVisible(() => this.recover(session)), graph.onStopped(() => this.recover(session)), this.env.devices.onChange(() => void this.fitMic(session))];
    session.unwatch = () => watches.forEach((stop) => stop());
    this.opened = true;
    this.set({ status: 'live', device: trackName(track) });
    // Headphones that connected while the capture was starting.
    if (session.look) void this.fitMic(session);
  }

  /** Headphones came or went mid-session, which can move the running track too: on to the mic that suits now (headset.ts). */
  private async fitMic(session: Session) {
    session.look = session.reacquiring || session.retrying || this.state.status === 'starting';
    const live = () => this.session === session && this.state.status === 'live';
    if (session.look || !live() || !session.stream) return;
    session.reacquiring = true;
    const other = await betterMic(this.env, session.stream, session.picked, this.silent, () => live() && ++session.moves <= MOVES);
    session.reacquiring = false;
    if (!live()) return stopAll(other?.stream);
    const moved = other?.stream.getAudioTracks()[0];
    if (other && moved) {
      ({ insteadOf: session.insteadOf, ours: session.ours } = other);
      this.use(session, other.stream, moved, other.unproven);
    }
    await this.settle(session, moved);
  }

  /** The mic Arpely chose is there but dead (a closed laptop's, an empty jack's): back to the browser's choice, and from there to another if one suits. While another request runs, the next block asks again. */
  private async leaveSilent(session: Session) {
    const live = () => this.session === session && this.state.status === 'live';
    if (!live() || session.reacquiring || session.retrying) return;
    session.check = null;
    const id = idOf(session.stream?.getAudioTracks()[0]);
    if (id) this.silent.add(id);
    session.reacquiring = true;
    const stream = await askMic(this.env).catch((err: unknown) => void console.warn('Staying on a microphone that gives no sound', err));
    session.reacquiring = false;
    if (!live()) return stopAll(stream ?? null);
    const track = stream?.getAudioTracks()[0];
    if (stream && track) {
      session.insteadOf = undefined;
      session.look = true;
      this.use(session, stream, track);
    }
    await this.settle(session, track);
  }

  /** After a request for another mic, `moved` if it opened: picks up what was held off meanwhile. */
  private async settle(session: Session, moved: MediaStreamTrack | undefined) {
    const track = session.stream?.getAudioTracks()[0];
    if (track?.readyState === 'ended') return void this.reacquire(session);
    if (moved?.muted) return this.retry(session, REACQUIRE_TRIES);
    // It stayed, but the sound may come from another mic now.
    if (!moved) this.set({ status: 'live', device: trackName(track) });
    if (session.look) await this.fitMic(session);
  }

  /** Feeds a fresh stream into the running graph in place of the session's old one. A mic still being checked is checked afresh. */
  private use(session: Session, stream: MediaStream, track: MediaStreamTrack, unproven = !!session.check) {
    session.graph.swap(stream);
    stopAll(session.stream);
    session.stream = stream;
    session.check = unproven ? silenceCheck(track, session.graph.now()) : null;
    this.watchTrack(session, track);
    this.set({ status: 'live', device: trackName(track) });
    this.resumeStopped(session);
  }

  private isRunning() {
    return this.state.status === 'starting' || this.state.status === 'live';
  }

  /**
   * Follows the session's current track. Ended: unplugged, revoked, or iOS cut it (Siri); a fresh request for the
   * same device tells those apart. Muted for a while in front: iOS kept it after an interruption.
   */
  private watchTrack(session: Session, track: MediaStreamTrack) {
    const mine = () => this.session === session && session.stream?.getAudioTracks()[0] === track;
    track.addEventListener('ended', () => {
      if (!mine()) return;
      // Still connecting: nothing to recover into yet.
      if (this.state.status !== 'live') return void this.lose(session, { status: 'device-lost' });
      void this.reacquire(session);
    });
    track.addEventListener('mute', () => {
      void this.env.wait(MUTE_GRACE_MS).then(() => {
        if (mine() && track.muted && this.env.visible()) void this.reacquire(session);
      });
    });
    // Safari's word that the running track now comes from another microphone.
    track.addEventListener('configurationchange', () => {
      if (mine()) void this.fitMic(session);
    });
  }

  /** The page is back in front, or the context stopped: ask for the mic again if iOS left its track dead or muted, else wake the audio. */
  private recover(session: Session) {
    const track = session.stream?.getAudioTracks()[0];
    if (track && (track.readyState === 'ended' || track.muted)) return void this.reacquire(session);
    this.resumeStopped(session);
    if (session.look) void this.fitMic(session);
  }

  /**
   * Asks for the same device again, without a gesture (allowed once granted), and feeds it into the running graph.
   * Only a final answer ends the session: the device is gone, or permission was withdrawn. Anything else (iOS
   * still holding the mic for Siri or a call refuses with NotReadableError) and a track that arrives muted are
   * tried again shortly, while in front, before the error shows.
   */
  private async reacquire(session: Session, tries = REACQUIRE_TRIES) {
    const live = () => this.session === session && this.state.status === 'live';
    if (!live() || session.reacquiring || session.retrying) return;
    session.reacquiring = true;
    // `exact`: an unplugged device must stay lost rather than quietly switch to the built-in mic, unless Arpely chose it.
    const deviceId = idOf(session.stream?.getAudioTracks()[0]);
    let stream: MediaStream | null = null;
    let error: unknown = null;
    try {
      stream = await askMic(this.env, deviceId).catch((err: unknown) => (session.ours && GONE.has((err as Error)?.name) && live() ? askMic(this.env) : Promise.reject(err as Error)));
    } catch (err) {
      error = err;
    }
    session.reacquiring = false;
    const track = stream?.getAudioTracks()[0];
    if (!live() || !track) {
      stopAll(stream);
      if (!live()) return;
      const state: InputState = stream ? { status: 'no-device' } : stateForMediaError(error);
      if (state.status !== 'denied' && state.status !== 'no-device' && tries > 1) return this.retry(session, tries - 1);
      console.error('Microphone could not be reopened', error);
      return this.lose(session, state.status === 'no-device' ? { status: 'device-lost' } : state);
    }
    this.use(session, stream as MediaStream, track);
    if (track.muted && tries > 1) await this.retry(session, tries - 1);
    // The device asked for can be "the default", and that may be another one by now.
    await this.fitMic(session);
  }

  /**
   * One more try after a pause, if the track is still unusable and the page still in front; else the next return tries.
   * The pause belongs to the chain: a refocus or context change during it would otherwise start a second chain.
   */
  private async retry(session: Session, tries: number) {
    session.retrying = true;
    try {
      await this.env.wait(MUTE_GRACE_MS);
    } finally {
      session.retrying = false;
    }
    const track = session.stream?.getAudioTracks()[0];
    if (track && (track.readyState === 'ended' || track.muted) && this.env.visible()) await this.reacquire(session, tries);
    else if (session.look && this.env.visible()) await this.fitMic(session);
  }

  private async lose(session: Session, state: InputState) {
    await this.release(session);
    if (session.generation === this.generation) this.set(state);
  }

  /** Wakes a stopped context. One that won't fails the session where the player sees it. */
  private resumeStopped(session: Session) {
    const current = () => this.session === session && this.state.status === 'live';
    if (!current() || session.graph.running) return;
    void wake(this.env, session.graph, current).then((message) => {
      if (message !== undefined) void this.lose(session, { status: 'failed', message });
    });
  }

  /** Closes what one session opened. Touches the shared fields only if that session is still the current one. */
  private async release(session: Session) {
    if (this.session === session) this.session = null;
    session.unwatch?.();
    session.unwatch = null;
    stopAll(session.stream);
    session.analysis = null;
    await session.graph.close();
  }

  private set(state: InputState) {
    this.state = state;
    this.listeners.forEach((l) => l());
  }
}
