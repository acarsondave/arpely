// @vitest-environment happy-dom
import { act, useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import type { SessionPlan } from '../plan/session';
import type { Task } from '../store/model';
import { Filming, useRec } from './film';

// A take that films, then hands back a clip; keepClip is the store write the session ends with.
const at = vi.hoisted(() => ({ keep: vi.fn<(clip: { lane?: string }) => Promise<void>>(async () => undefined) }));
vi.mock('../store/library', () => ({ library: { keepClip: at.keep }, useLibrary: () => ({ film: 'on', status: 'ready' }) }));
vi.mock('../app/camera', () => {
  const track = { getSettings: () => ({ deviceId: 'front' }), addEventListener: () => undefined, removeEventListener: () => undefined };
  return {
    schedulePref: { use: () => ({ mode: 'every', days: [] }), useKnown: () => true },
    skippedPref: { use: () => '', useKnown: () => true, set: async () => undefined },
    // happy-dom's video element takes only a real MediaStream; its tracks are the fake above.
    openCamera: async () => Object.assign(new MediaStream(), { getVideoTracks: () => [track] }),
    cameras: async () => [{ id: 'front', name: 'Front' }],
    stopCamera: () => undefined,
    cameraTrouble: () => 'Camera trouble',
    film: () => ({ finish: async () => new Blob(['v']), discard: () => undefined }),
  };
});
vi.mock('../ui/parts', () => ({ Overlay: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock('../ui/media', () => ({ BP: {}, useMedia: () => false, useDesktop: () => false }));
vi.mock('../app/shortcuts', () => ({ useShortcuts: () => undefined }));
vi.mock('../ui/InfoTip', () => ({ InfoTip: ({ text }: { text: string }) => <i>{text}</i> }));

const task = (drill: Task['drill']): Task => ({ id: drill, title: drill, drill, seconds: 60, note: '' });
const plan = (drill: Task['drill']): SessionPlan => ({ mode: 'task', routineId: 'r', routineName: 'R', tasks: [task(drill)], createdAt: 0 });

const got: { stop?: () => Promise<boolean> } = {};
const Probe = () => {
  const stop = useRec()?.stop;
  useEffect(() => {
    got.stop = stop;
  });
  return null;
};

/** Mounts a session, opens the camera and taps Film, so a take is rolling. */
async function rolling(drill: Task['drill']) {
  const m = mount(
    <Filming plan={plan(drill)}>
      <Probe />
    </Filming>,
  );
  await act(async () => undefined);
  const filmButton = [...m.el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Film');
  act(() => filmButton?.click());
  expect(got.stop).toBeTypeOf('function');
  return m;
}

afterEach(() => {
  at.keep.mockReset();
  got.stop = undefined;
});

describe('keeping the take', () => {
  it('keeps the clip when the session stops it, filed under Songs for a song session', async () => {
    const m = await rolling('song');
    expect(await act(() => got.stop?.() as Promise<boolean>)).toBe(true);
    expect(at.keep).toHaveBeenCalledTimes(1);
    expect(at.keep.mock.calls[0]?.[0]).toMatchObject({ lane: 'songs' });
    m.unmount();
  });

  it('keeps the clip when the session leaves mid-take', async () => {
    const m = await rolling('changes');
    m.unmount();
    await act(async () => undefined);
    expect(at.keep).toHaveBeenCalledTimes(1);
    expect(at.keep.mock.calls[0]?.[0]).not.toHaveProperty('lane');
  });

  it('says Recording stopped and resolves false when the clip cannot be kept, so Close can hold', async () => {
    at.keep.mockRejectedValueOnce(new Error('Disk gone'));
    const m = await rolling('changes');
    expect(await act(() => got.stop?.() as Promise<boolean>)).toBe(false);
    expect(m.el.textContent).toContain('Recording stopped');
    m.unmount();
  });

  it('a second Close while the clip saves waits on the same save, not a fresh exit', async () => {
    let release = () => {};
    at.keep.mockImplementationOnce(() => new Promise<void>((r) => (release = r)));
    const m = await rolling('changes');
    const first = got.stop?.();
    await act(async () => undefined);
    const second = got.stop?.();
    expect(second).toBe(first);
    expect(got.stop).toBeTypeOf('function');
    release();
    expect(await act(() => second as Promise<boolean>)).toBe(true);
    expect(at.keep).toHaveBeenCalledTimes(1);
    m.unmount();
  });
});
