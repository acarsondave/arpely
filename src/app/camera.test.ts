import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const pref = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../store/prefs', () => ({ getPref: pref.get }));

// The quality is read once per app start, so each case starts the module afresh.
const openCamera = async () => (await import('./camera')).openCamera();

function stubCamera() {
  const getUserMedia = vi.fn(async () => ({}) as MediaStream);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  return getUserMedia;
}

const asked = (gum: ReturnType<typeof stubCamera>) => (gum.mock.calls[0] as unknown as [MediaStreamConstraints])[0].video as MediaTrackConstraints;

describe('openCamera quality', () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it('asks for the saved 1080p frame', async () => {
    pref.get.mockResolvedValue('1080p');
    const gum = stubCamera();
    await openCamera();
    expect(asked(gum)).toMatchObject({ facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1080 } });
  });

  it('opens at 720p when nothing is saved or storage fails', async () => {
    for (const read of [() => Promise.resolve(undefined), () => Promise.reject(new Error('blocked'))]) {
      vi.resetModules();
      pref.get.mockImplementation(read);
      const gum = stubCamera();
      await openCamera();
      expect(asked(gum)).toMatchObject({ width: { ideal: 1280 }, height: { ideal: 720 } });
    }
  });
});
