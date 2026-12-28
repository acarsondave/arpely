// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A published default voice, whichever voices the build ships.
vi.mock('./coachVoices.json', () => ({ default: { default: 'v2', voices: { v2: { dir: 'v2.a', bytes: 10, files: 2, preview: 'p-0' } } } }));

/** A context that records what it was asked to start, on a clock the test moves. */
class FakeContext {
  static last: FakeContext;
  state = 'suspended';
  currentTime = 0;
  onstatechange: (() => void) | null = null;
  changed: (() => void)[] = [];
  addEventListener(_: string, f: () => void) {
    this.changed.push(f);
  }
  started: { at: number; stoppedAt: number | null; onended: (() => void) | null }[] = [];
  constructor() {
    FakeContext.last = this;
  }
  resume() {
    this.state = 'running';
    this.onstatechange?.();
    return Promise.resolve();
  }
  suspend() {
    this.state = 'suspended';
    this.onstatechange?.();
    return Promise.resolve();
  }
  decodeAudioData() {
    // Decoding takes real time: the clock moves while the lines load.
    this.currentTime += decodeSec;
    vi.advanceTimersByTime(decodeSec * 1000);
    return Promise.resolve({});
  }
  createGain() {
    return { gain: { setTargetAtTime: () => undefined }, connect: () => undefined };
  }
  createBufferSource() {
    const node = {
      at: -1,
      stoppedAt: null as number | null,
      buffer: null,
      onended: null as (() => void) | null,
      connect: () => undefined,
      start: (at: number) => {
        node.at = at;
        this.started.push(node);
      },
      stop: (at: number) => void (node.stoppedAt = at),
    };
    return node;
  }
  get destination() {
    return {};
  }
}

const MANIFEST = { lines: { rest: [[0, 1000], [1, 1200], [2, 900], [3, 1100], [4, 1300]], session_start: [[0, 2000]], intro_changes: [[0, 3000]] } };
let manifest: unknown = MANIFEST;
let decodeSec = 0.05;
const urls: string[] = [];

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ['performance', 'setTimeout'] });
  urls.length = 0;
  manifest = MANIFEST;
  decodeSec = 0.05;
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      urls.push(url);
      if (url.endsWith('manifest.json')) return Promise.resolve({ ok: manifest !== null, status: 404, json: () => Promise.resolve(manifest) });
      return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) });
    }),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function ready() {
  const coach = await import('./coach');
  await coach.loadCoach();
  dispatchEvent(new Event('pointerdown'));
  await Promise.resolve();
  return coach;
}
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

describe('coach voice', () => {
  it('stays quiet until a touch unlocks audio', async () => {
    const coach = await import('./coach');
    await coach.loadCoach();
    expect(coach.say(['rest'])).toBe(0);
    dispatchEvent(new Event('pointerdown'));
  });

  it('plays lines back to back after the lead, inside the time it returns, even when decoding is slow', async () => {
    const coach = await ready();
    decodeSec = 0.15;
    const ms = coach.say(['session_start', 'intro_changes']);
    expect(ms).toBe(400 + 2000 + 300 + 3000 + 300);
    await flush();
    const [a, b] = FakeContext.last.started.map((s) => s.at);
    expect(a).toBeCloseTo(0.4, 5);
    expect(b).toBeCloseTo(0.4 + 2 + 0.3, 5);
  });

  it('skips lines not ready soon after the lead rather than run into what follows', async () => {
    const coach = await ready();
    decodeSec = 0.4;
    const skipped = vi.fn();
    coach.say(['session_start', 'intro_changes'], { skipped });
    await flush();
    expect(FakeContext.last.started).toHaveLength(0);
    // The intro is told, so it waits on its stand-in rather than the silence of lines never said.
    expect(skipped).toHaveBeenCalledOnce();
  });

  it('starts a slow line late where there is room, but only if it still ends in time', async () => {
    const coach = await ready();
    decodeSec = 1.5;
    // 5.3 s of lines that take 3 s to load, so 2.6 s late: they end inside a 10 s rest.
    coach.say(['session_start', 'intro_changes'], { room: 10_000 });
    await flush();
    const at = FakeContext.last.started.map((s) => s.at);
    expect(at).toHaveLength(2);
    expect(at[1]).toBeCloseTo((at[0] ?? 0) + 2.3, 5);
  });

  it('drops a late line that would outlast its room, or is too late to belong', async () => {
    for (const [slow, room] of [[1.5, 7000], [2, Infinity]] as const) {
      vi.resetModules();
      const coach = await ready();
      decodeSec = slow;
      coach.say(['session_start', 'intro_changes'], { room });
      await flush();
      expect(FakeContext.last.started).toHaveLength(0);
      decodeSec = 0.05;
    }
  });

  it('starts late where the caller can wait, and says by how much before its time is up', async () => {
    const coach = await ready();
    decodeSec = 0.6;
    const [skipped, late] = [vi.fn(), vi.fn()];
    // 1.2 s to load, so 0.8 s after the lead.
    const ms = coach.say(['session_start', 'intro_changes'], { skipped, late });
    await flush();
    expect(late).toHaveBeenCalledExactlyOnceWith(800);
    expect(skipped).not.toHaveBeenCalled();
    const [a, b] = FakeContext.last.started.map((s) => s.at);
    expect(b).toBeCloseTo((a ?? 0) + 2.3, 5);
    expect((b ?? 0) + 3 + 0.3).toBeCloseTo((ms + 800) / 1000, 5); // Moved by `late`, what follows still comes after the pause.
  });

  it('gives up on lines later than a caller should wait, or than a short line’s own time', async () => {
    for (const [slow, keys] of [[1, ['session_start', 'intro_changes']], [1.8, ['rest']]] as const) {
      vi.resetModules();
      const coach = await ready();
      decodeSec = slow;
      const [skipped, late] = [vi.fn(), vi.fn()];
      coach.say([...keys], { skipped, late });
      await flush();
      expect(FakeContext.last.started).toHaveLength(0);
      expect(late).not.toHaveBeenCalled();
      expect(skipped).toHaveBeenCalledOnce();
      decodeSec = 0.05;
    }
  });

  it('waits for audio still starting when the clips are ready first, even if resume() never settles', async () => {
    const resume = vi.spyOn(FakeContext.prototype, 'resume').mockImplementation(function (this: FakeContext) {
      setTimeout(() => {
        this.state = 'running';
        this.changed.forEach((f) => f());
      }, 1300);
      return new Promise(() => undefined);
    });
    try {
      const coach = await ready();
      const late = vi.fn();
      coach.say(['session_start', 'intro_changes'], { late });
      await flush();
      expect(FakeContext.last.started).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(1300);
      expect(FakeContext.last.started).toHaveLength(2);
      expect(late).toHaveBeenCalledOnce();
    } finally {
      resume.mockRestore();
    }
  });

  it('runs audio for taps only while the voice is on, and rests it after a session until the next tap', async () => {
    let on = false;
    vi.doMock('../app/coachVoice', () => ({ coachVoice: { get: () => on, isKnown: () => true, subscribe: () => () => {} } }));
    try {
      const coach = await import('./coach');
      const made = FakeContext.last;
      dispatchEvent(new Event('pointerdown'));
      expect(FakeContext.last).toBe(made);
      on = true;
      coach.wakeCoach(); // The tap that turns the voice on.
      const ctx = FakeContext.last;
      expect(ctx).not.toBe(made);
      expect(ctx.state).toBe('running');
      coach.sleepCoach();
      vi.advanceTimersByTime(100); // After the line’s fade.
      expect(ctx.state).toBe('suspended');
      dispatchEvent(new Event('pointerdown'));
      expect(ctx.state).toBe('running');
      on = false;
      coach.sleepCoach();
      vi.advanceTimersByTime(100);
      dispatchEvent(new Event('pointerdown'));
      expect(ctx.state).toBe('suspended');
    } finally {
      vi.doUnmock('../app/coachVoice');
    }
  });

  it('plays on time lines prepared ahead, however slow they were to load', async () => {
    const coach = await ready();
    decodeSec = 0.7;
    coach.prepare(() => ['rest', 'intro_changes']);
    await flush();
    const now = FakeContext.last.currentTime;
    const ms = coach.say(['rest', 'intro_changes']);
    await flush();
    const first = (ms - 400 - 300 - 3000 - 300) / 1000;
    expect(FakeContext.last.started.map((s) => s.at - now)).toEqual([expect.closeTo(0.4, 5), expect.closeTo(0.4 + first + 0.3, 5)]);
  });

  it('does not repeat any of the last three takes of a situation', async () => {
    const coach = await ready();
    // Every take of the rest has its own length, so the time say() returns names the take.
    const takes = Array.from({ length: 40 }, () => coach.say(['rest']));
    for (let i = 3; i < takes.length; i++) expect(takes.slice(i - 3, i)).not.toContain(takes[i]);
  });

  it('never starts a line stopped while it loaded, and fades one already playing with the mic deaf to it', async () => {
    const [coach, { inTail }] = [await ready(), await import('./tail')];
    coach.say(['rest']);
    coach.stopCoach();
    await flush();
    expect([FakeContext.last.started.length, inTail(0, 0)]).toEqual([0, false]);
    coach.say(['rest']);
    await flush();
    FakeContext.last.currentTime += 1; // Past the lead: the line can be heard.
    coach.stopCoach();
    expect([(FakeContext.last.started[0]?.stoppedAt ?? 0) > 0, inTail(0, 0)]).toEqual([true, true]);
  });

  it('stays quiet on a manifest without lines, and asks again later', async () => {
    manifest = { nope: 1 };
    const coach = await import('./coach');
    await coach.loadCoach();
    dispatchEvent(new Event('pointerdown'));
    expect(coach.say(['rest'])).toBe(0);
    manifest = MANIFEST;
    await coach.loadCoach();
    expect(coach.say(['rest'])).toBeGreaterThan(0);
  });

  /** A coach saying two lines when the voice in use changes to v9.a; `loads` tells whether v9.a was asked for. */
  async function changeMidLine(run: (coach: Awaited<ReturnType<typeof ready>>, ms: number, loads: () => boolean) => Promise<void>) {
    let dir = 'v2.a';
    let changed: () => void = () => undefined;
    vi.doMock('../app/coachVoices', () => ({ activeVoice: () => ({ dir }), isChecked: () => true, onVoiceChange: (l: () => void) => void (changed = l) }));
    try {
      const coach = await ready();
      const ms = coach.say(['session_start', 'intro_changes']);
      await flush();
      expect(FakeContext.last.started).toHaveLength(2);
      dir = 'v9.a'; // The stored choice arrives while the intro plays.
      changed();
      await run(coach, ms, () => urls.some((u) => u.includes('v9.a')));
    } finally {
      vi.doUnmock('../app/coachVoices');
    }
  }

  it('holds a voice change that lands mid-line until the line is over, however far the audio clock lags', () =>
    changeMidLine(async (_, ms, loads) => {
      const ctx = FakeContext.last;
      expect(ctx.started.every((s) => s.stoppedAt === null)).toBe(true);
      expect(loads()).toBe(false);
      ctx.currentTime += ms / 1000 - 1; // The wall clock says it's over; the audio has a second to go.
      vi.advanceTimersByTime(ms + 100);
      expect(ctx.started.every((s) => s.stoppedAt === null)).toBe(true);
      expect(loads()).toBe(false);
      ctx.currentTime += 1;
      vi.advanceTimersByTime(1100);
      await flush();
      expect(loads()).toBe(true);
    }));

  it('says a line that cuts another short in the voice still loaded, then changes voice', () =>
    changeMidLine(async (coach, _, loads) => {
      const ctx = FakeContext.last;
      const ms = coach.say(['rest']);
      expect(ms).toBeGreaterThan(0);
      await flush();
      expect(ctx.started).toHaveLength(3);
      expect(loads()).toBe(false);
      ctx.currentTime += ms / 1000;
      vi.advanceTimersByTime(10_000);
      await flush();
      expect(loads()).toBe(true);
    }));

  it('holds a voice change until a line that started late is over', () =>
    changeMidLine(async (coach, _, loads) => {
      const ctx = FakeContext.last;
      decodeSec = 2;
      const from = ctx.currentTime;
      const line = coach.say(['rest'], { room: 20_000 }) - 700; // Less the lead and the pause after.
      await flush();
      expect(ctx.started).toHaveLength(3);
      expect(ctx.started[2]?.at).toBeCloseTo(from + 2, 5);
      ctx.currentTime = from + 2 + line / 1000 - 0.1;
      vi.advanceTimersByTime(10_000);
      await flush();
      expect(ctx.started[2]?.stoppedAt).toBeNull();
      expect(loads()).toBe(false);
      ctx.currentTime += 1;
      vi.advanceTimersByTime(10_000);
      await flush();
      expect(loads()).toBe(true);
    }));

  it('applies a change held during a sample once the line that cut it off is over', () =>
    changeMidLine(async (coach, _, loads) => {
      const ctx = FakeContext.last;
      coach.previewVoice('v2.a', 'p-0', true, () => undefined);
      vi.advanceTimersByTime(10_000); // The first line's own wait runs out while the sample plays.
      expect(loads()).toBe(false);
      const ms = coach.say(['rest']);
      ctx.currentTime += ms / 1000;
      vi.advanceTimersByTime(ms + 100);
      expect(loads()).toBe(true);
    }));

  it('applies a held change when a sample is stopped', () =>
    changeMidLine(async (coach, _, loads) => {
      coach.previewVoice('v2.a', 'p-0', true, () => undefined);
      vi.advanceTimersByTime(10_000);
      expect(loads()).toBe(false);
      coach.sleepCoach();
      expect(loads()).toBe(true);
    }));

  it('applies a held change when the next line has nothing to say', () =>
    changeMidLine(async (coach, _, loads) => {
      coach.previewVoice('v2.a', 'p-0', true, () => undefined);
      vi.advanceTimersByTime(10_000);
      expect(loads()).toBe(false);
      expect(coach.say(['no_such_line'])).toBe(0);
      expect(loads()).toBe(true);
    }));

  it('rests the audio when a sample ends by itself, but not when one replaced by another ends late', async () => {
    const coach = await ready();
    const ctx = FakeContext.last;
    const [first, second] = [vi.fn(), vi.fn()];
    coach.previewVoice('v2.a', 'p-0', true, first);
    await flush();
    coach.previewVoice('v2.a', 'p-0', true, second);
    await flush();
    ctx.started[0]?.onended?.();
    vi.advanceTimersByTime(100);
    expect(first).toHaveBeenCalledOnce();
    expect(ctx.state).toBe('running');
    ctx.started[1]?.onended?.();
    vi.advanceTimersByTime(100);
    expect(second).toHaveBeenCalledOnce();
    expect(ctx.state).toBe('suspended');
  });

  it('counts after a line, never on it: late by what is left of the line, in step, and spared as the drill opens', async () => {
    const coach = await ready();
    const words = [1, 2, 3].map(() => ({ duration: 0.4 }) as AudioBuffer);
    coach.say(['session_start']);
    await flush();
    const ctx = FakeContext.last;
    const [line] = ctx.started;
    // The line ends 2 s after it starts. Asked for a word 0.5 s before that, it waits for the end.
    ctx.currentTime = (line?.at ?? 0) + 1.1;
    const wait = coach.bookLine(words, 0.4, 0.6);
    const at = ctx.started.slice(1).map((s) => s.at);
    expect(wait).toBeCloseTo(0.55, 5);
    expect(at.map((t) => t - (line?.at ?? 0) - 2)).toEqual([0.05, 0.65, 1.25].map((t) => expect.closeTo(t, 5)));
    coach.stopCoach(true);
    expect(ctx.started.every((s) => s.stoppedAt === null)).toBe(true);
    coach.stopCoach();
    expect(ctx.started.slice(1).every((s) => s.stoppedAt !== null)).toBe(true);
  });

  it('counts on time over a line that is still loading, which then stays quiet', async () => {
    const coach = await ready();
    const files = vi.mocked(fetch).getMockImplementation();
    let land: () => void = () => undefined;
    vi.mocked(fetch).mockImplementation((...a) => new Promise((ok) => (land = () => void ok(files?.(...a) as Promise<Response>))));
    coach.say(['session_start'], { late: () => undefined });
    await flush();
    const words = [1, 2, 3].map(() => ({ duration: 0.4 }) as AudioBuffer);
    expect(coach.bookLine(words, 0.4, 0.6)).toBe(0);
    land();
    await flush();
    expect(FakeContext.last.started).toHaveLength(3);
  });
});
