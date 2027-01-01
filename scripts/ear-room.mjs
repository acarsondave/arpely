// A room for `npm run verify:ear`: a microphone that hears a singer, a guitar and the app's own speaker.
//
// It replaces getUserMedia before the app loads. Everything the app plays also reaches the microphone, as from a phone lying on a table,
// so a drill that mistook its own sound for an answer would show it here.

/** Runs in the page. `echo` is how loud the app's own sound is at the microphone; `refuse` turns the microphone down. */
export function roomScript({ echo, refuse }) {
  const connect = AudioNode.prototype.connect;
  let mic = null;
  const speakers = new Map();
  const open = () => {
    if (mic) return mic;
    const ctx = Object.assign(new AudioContext(), { isRoom: true }), out = ctx.createMediaStreamDestination(), bus = ctx.createGain();
    bus.isRoom = true;
    connect.call(bus, out);
    const hiss = ctx.createBufferSource();
    hiss.buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    hiss.buffer.getChannelData(0).forEach((_, i, a) => { a[i] = (Math.random() * 2 - 1) * 0.0008; });
    hiss.loop = true;
    connect.call(hiss, bus);
    hiss.start();
    mic = { ctx, out, bus };
    for (const stream of speakers.values()) wire(stream);
    return mic;
  };
  const wire = (stream) => {
    const gain = mic.ctx.createGain();
    gain.gain.value = echo;
    connect.call(connect.call(mic.ctx.createMediaStreamSource(stream), gain), mic.bus);
  };
  /** What the microphone hears of each element. Stopped with pause() itself: a load() right after it drops the event. */
  const heard = new WeakMap(), pause = HTMLMediaElement.prototype.pause;
  HTMLMediaElement.prototype.pause = function () {
    heard.get(this)?.stop();
    heard.delete(this);
    return pause.call(this);
  };
  /** A file the app plays, at the microphone too. */
  const overhear = async (el) => {
    const { ctx, bus } = mic, src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = await ctx.decodeAudioData(await (await fetch(el.src)).arrayBuffer());
    gain.gain.value = echo;
    connect.call(connect.call(src, gain), bus);
    if (el.paused) return;
    src.start(0, el.currentTime);
    heard.set(el, src);
  };
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to === this.context.destination && !(this.context instanceof OfflineAudioContext) && !(mic && this.context === mic.ctx)) {
      if (!speakers.has(this.context)) {
        const tap = this.context.createMediaStreamDestination();
        tap.isTap = true;
        speakers.set(this.context, tap.stream);
        this.context.__tap = tap;
        if (mic) wire(tap.stream);
      }
      connect.call(this, this.context.__tap);
    }
    return connect.call(this, to, ...rest);
  };
  // Every guitar note the app itself starts.
  window.__plays = [];
  const begin = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...when) {
    if (!this.context.isRoom && !(this.context instanceof OfflineAudioContext) && this.buffer?.duration > 1) window.__plays.push(this.context.currentTime);
    return begin.apply(this, when);
  };
  // Safari on a Mac plays each sound as a file instead (src/audio/files.ts): one for a question, however many notes it has.
  window.__files = [];
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    const file = { at: performance.now(), sec: this.duration, said: 'no answer' };
    window.__files.push(file);
    const playing = play.call(this);
    playing.then(() => {
      file.said = 'ok';
      if (mic) overhear(this);
    }, (e) => (file.said = String(e)));
    return playing;
  };
  navigator.mediaDevices ??= {};
  // On the prototype where there is one: WebKit may hand out a new mediaDevices object, without what was put on the old.
  Object.defineProperty(globalThis.MediaDevices?.prototype ?? navigator.mediaDevices, 'getUserMedia', {
    configurable: true,
    value: async () => {
      if (window.__refuse ?? refuse) throw new DOMException('Permission denied', 'NotAllowedError');
      const m = open();
      await m.ctx.resume();
      const stream = m.out.stream.clone();
      m.given = stream.getTracks();
      return stream;
    },
  });
  // WebKit starts no sound before the page is pressed, this room's included.
  addEventListener('pointerdown', () => void open().ctx.resume(), { capture: true, once: true });
  /** The microphone is unplugged. */
  window.__lose = () => mic?.given.forEach((t) => (t.stop(), t.dispatchEvent(new Event('ended'))));
  /** Sounds for the length of the samples. */
  window.__sound = (samples, rate) => new Promise((done) => {
    const m = open(), src = m.ctx.createBufferSource();
    src.buffer = m.ctx.createBuffer(1, samples.length, rate);
    src.buffer.getChannelData(0).set(samples);
    connect.call(src, m.bus);
    src.onended = done;
    src.start();
  });
  // The same singer every run.
  let seed = 7;
  const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  window.__voice = (midi, sec) => {
    const rate = 44100, x = new Float32Array(Math.round(sec * rate)), every = Math.round(rate / 40); // It trembles by a few cents from one moment to the next, as a real voice does.
    let phase = 0, from = 0, to = 0;
    for (let i = 0; i < x.length; i++) {
      if (i % every === 0) { from = to; to = (random() * 2 - 1) * 28; }
      const cents = from + (to - from) * ((i % every) / every);
      phase += (2 * Math.PI * 440 * 2 ** ((midi - 69 + cents / 100) / 12)) / rate;
      const level = 0.12 * Math.min(1, i / rate / 0.1, (x.length - i) / rate / 0.05);
      for (let k = 1; k <= 5; k++) x[i] += (level / k) * Math.sin(k * phase);
    }
    return window.__sound(x, rate);
  };
  window.__string = (midi, sec) => {
    const rate = 44100, x = new Float32Array(Math.round(sec * rate)), hz = 440 * 2 ** ((midi - 69) / 12);
    for (let i = 0; i < x.length; i++) {
      const t = i / rate;
      for (let k = 1; k <= 6; k++) x[i] += (0.2 / k) * Math.sin(2 * Math.PI * hz * k * t) * Math.exp(-t * (0.8 + 0.5 * k)) * Math.min(1, t / 0.004, (x.length - i) / rate / 0.02);
    }
    return window.__sound(x, rate);
  };
}
