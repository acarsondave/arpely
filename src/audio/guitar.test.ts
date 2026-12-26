import { describe, expect, it, vi } from 'vitest';
import { strum, zoneFor, type Guitar } from './guitar';
import ZONES from './samples/zones.json';

const cents = (rate: number) => 1200 * Math.log2(rate);

describe('zoneFor', () => {
  it('bends every note E2 to E6 from a recorded note at most a fret or two away, correcting its tuning', () => {
    for (const kind of ['acoustic', 'nylon', 'electric'] as const) {
      for (let midi = 40; midi <= 88; midi++) {
        const { zone, rate } = zoneFor(ZONES[kind], { midi });
        // The top recorded note also covers the few frets past it.
        expect(Math.abs(midi - zone.key)).toBeLessThanOrEqual(midi > 84 ? 5 : 2);
        // Played at `rate`, the note recorded `zone.cents` sharp of its key lands exactly on `midi`.
        expect(cents(rate) + zone.cents - (midi - zone.key) * 100).toBeCloseTo(0, 6);
      }
    }
  });

  it('plays a fret from its own string, at the strength asked for', () => {
    // A3 is the 7th fret of the D string or the 2nd of the G.
    expect(zoneFor(ZONES.acoustic, { midi: 57, s: 3 }).zone.s).toBe(3);
    expect(zoneFor(ZONES.acoustic, { midi: 57, s: 2 }).zone.s).toBe(2);
    expect(zoneFor(ZONES.acoustic, { midi: 57, s: 2, hard: true }).zone.layer).toBe(1);
    // An open A on a guitar tuned to A4 = 430 is still the A string.
    expect(zoneFor(ZONES.acoustic, { midi: 44.6 }).zone.s).toBe(4);
  });

  it('takes the note above on a tie, so a gap is filled by bending down', () => {
    const zone = { s: 5, layer: 0, cents: 0 };
    expect(zoneFor([{ ...zone, key: 40 }, { ...zone, key: 44 }], { midi: 42 }).zone.key).toBe(44);
  });
});

describe('strum', () => {
  type Hit = { midi: number; at: number; gain: number; released?: number };
  const fake = () => {
    const hits: Hit[] = [];
    const guitar: Guitar = {
      pluck: (_out, midi, at, gain = 1) => {
        const hit: Hit = { midi, at, gain };
        hits.push(hit);
        return { release: (t) => void (hit.released = t) };
      },
    };
    return { guitar, hits };
  };
  const out = {} as AudioNode;

  it('rolls a down stroke low to high and an up stroke high to low, 10 to 25 ms a string', () => {
    for (let run = 0; run < 50; run++) {
      const { guitar, hits } = fake();
      strum(guitar, out, [43, 47, 50], 1, 'down', 0.5);
      strum(guitar, out, [43, 47, 50], 2, 'up', 0.5);
      expect(hits.map((h) => h.midi)).toEqual([43, 47, 50, 50, 47, 43]);
      for (const stroke of [hits.slice(0, 3), hits.slice(3)]) {
        for (let k = 1; k < stroke.length; k++) {
          const gap = (stroke[k]?.at ?? 0) - (stroke[k - 1]?.at ?? 0);
          expect(gap).toBeGreaterThanOrEqual(0.01 - 0.003);
          expect(gap).toBeLessThanOrEqual(0.025);
        }
        for (const h of stroke) expect(h.gain).toBeGreaterThan(0.5 * 0.84);
      }
    }
  });

  it('damps a ringing string as the pick reaches it and leaves a missed one ringing', () => {
    const { guitar, hits } = fake();
    const first = strum(guitar, out, [43, 47, 50], 1, 'down', 0.5);
    strum(guitar, out, [null, 47, 50], 2, 'up', 0.5, first);
    expect(hits[0]?.released).toBeUndefined();
    expect(hits[1]?.released).toBe(hits[4]?.at);
    expect(hits[2]?.released).toBe(hits[3]?.at);
  });
});

// Loaded afresh each time, with all 332 recordings' addresses, which a busy machine takes seconds over.
describe('loadGuitar', () => {
  it('stays on Opus when a fetch fails, retries it, and falls back to MP3 once Opus won’t decode', async () => {
    // Each file's bytes are its extension, so the fake decoder can refuse Opus the way older Safari does.
    let online = false;
    const asked: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      asked.push(url.split('.').pop() ?? '');
      if (!online) throw new TypeError('offline');
      return { ok: true, arrayBuffer: async () => new TextEncoder().encode(url.split('.').pop()).buffer };
    });
    const context = () =>
      ({ decodeAudioData: async (b: ArrayBuffer) => {
        if (new TextDecoder().decode(b) === 'webm') throw new Error('no Opus');
        return {} as AudioBuffer;
      } }) as unknown as BaseAudioContext;
    vi.resetModules();
    const { loadGuitar: load } = await import('./guitar');
    const c = context();

    await expect(load(c, 'acoustic')).rejects.toThrow('didn’t load');
    expect(new Set(asked)).toEqual(new Set(['webm']));

    online = true;
    asked.length = 0;
    await expect(load(c, 'acoustic')).resolves.toBeDefined();
    expect(new Set(asked)).toEqual(new Set(['webm', 'mp3']));

    // The codec is learned: a later set goes straight to MP3.
    asked.length = 0;
    await load(context(), 'nylon');
    expect(new Set(asked)).toEqual(new Set(['mp3']));
    vi.unstubAllGlobals();
  }, 30_000);

  it('plays with the notes it has when some didn’t load, and tries the missing ones again next time', async () => {
    // Offline before the background fill reached them: only the lowest recorded note is saved.
    const { default: zones } = await import('./samples/zones.json');
    const first = zones.acoustic[0];
    const low = `${first?.s}-${first?.key}-${first?.layer}`;
    const missing = new Set<string>();
    vi.stubGlobal('fetch', async (url: string) => {
      const saved = url.endsWith(`/${low}.webm`) || url.endsWith(`/${low}.mp3`);
      if (!saved) {
        missing.add(url);
        throw new TypeError('offline');
      }
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) };
    });
    vi.resetModules();
    const { loadGuitar: load } = await import('./guitar');
    const c = { decodeAudioData: async () => ({}) as AudioBuffer } as unknown as BaseAudioContext;
    await expect(load(c, 'acoustic')).resolves.toBeDefined();
    const before = missing.size;
    expect(before).toBeGreaterThan(0);
    missing.clear();
    await load(c, 'acoustic');
    expect(missing.size).toBe(before);
    vi.unstubAllGlobals();
  }, 30_000);
});

