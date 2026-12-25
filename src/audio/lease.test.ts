import { describe, expect, it, vi } from 'vitest';
import { MicLease } from './lease';

const fakeMic = (status: string) => {
  const mic = {
    status,
    getState: () => ({ status: mic.status }),
    start: vi.fn(() => {
      mic.status = 'live';
      return Promise.resolve();
    }),
    stop: vi.fn(() => Promise.resolve()),
  };
  return mic;
};

describe('MicLease', () => {
  it('turns off a mic it turned on when the surface closes', async () => {
    const mic = fakeMic('off');
    const lease = new MicLease(mic);
    await lease.start();
    lease.release();
    lease.release();
    expect(mic.stop).toHaveBeenCalledTimes(1);
  });

  it('leaves a mic that was already on', async () => {
    const mic = fakeMic('live');
    const lease = new MicLease(mic);
    await lease.start();
    lease.release();
    expect(mic.stop).not.toHaveBeenCalled();
  });

  it('keeps the mic on when handed to the next screen', async () => {
    const mic = fakeMic('prompt');
    const lease = new MicLease(mic);
    await lease.start();
    lease.keep();
    lease.release();
    expect(mic.stop).not.toHaveBeenCalled();
  });

  it('turns off a mic it was handed, once it closes too', async () => {
    const mic = fakeMic('prompt');
    const setup = new MicLease(mic);
    await setup.start();
    setup.keep();
    setup.release();
    const practice = new MicLease(mic);
    practice.adopt();
    const later = new MicLease(mic);
    later.adopt();
    later.release();
    expect(mic.stop).not.toHaveBeenCalled();
    practice.release();
    expect(mic.stop).toHaveBeenCalledTimes(1);
  });

  it('turns the mic off after all when the handover is taken back', async () => {
    const mic = fakeMic('prompt');
    const lease = new MicLease(mic);
    await lease.start();
    lease.keep();
    lease.keep(false);
    lease.release();
    expect(mic.stop).toHaveBeenCalledTimes(1);
  });

  it('turns the mic off when the handover is taken back after closing', async () => {
    const mic = fakeMic('prompt');
    const lease = new MicLease(mic);
    await lease.start();
    lease.keep();
    lease.release();
    lease.keep(false);
    expect(mic.stop).toHaveBeenCalledTimes(1);
  });

  it('turns off a handed-over mic that no screen takes', async () => {
    vi.useFakeTimers();
    const mic = fakeMic('prompt');
    const setup = new MicLease(mic);
    await setup.start();
    setup.keep();
    setup.release();
    vi.advanceTimersByTime(60_000);
    expect(mic.stop).toHaveBeenCalledTimes(1);
    const later = new MicLease(mic);
    later.adopt();
    later.release();
    expect(mic.stop).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('leaves a mic that was taken over running', async () => {
    vi.useFakeTimers();
    const mic = fakeMic('prompt');
    const setup = new MicLease(mic);
    await setup.start();
    setup.keep();
    setup.release();
    new MicLease(mic).adopt();
    vi.advanceTimersByTime(60_000);
    expect(mic.stop).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('hands on only a mic that is live', async () => {
    const mic = fakeMic('prompt');
    const setup = new MicLease(mic);
    await setup.start();
    mic.status = 'denied';
    setup.keep();
    setup.release();
    expect(mic.stop).toHaveBeenCalledTimes(1);
  });

  it('takes over nothing from a mic someone else turned on', () => {
    const mic = fakeMic('live');
    const lease = new MicLease(mic);
    lease.adopt();
    lease.release();
    expect(mic.stop).not.toHaveBeenCalled();
  });

  it('does nothing when the mic was never started', () => {
    const mic = fakeMic('off');
    new MicLease(mic).release();
    expect(mic.stop).not.toHaveBeenCalled();
  });
});
