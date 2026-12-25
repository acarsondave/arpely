type Mic = { getState(): { status: string }; start(deviceId?: string): Promise<void>; stop(): Promise<void> };

/** Mics left running by a closed surface, until the next one takes them over or the wait below ends. */
const handedOn = new Map<Mic, ReturnType<typeof setTimeout>>();
/** The next screen may never open (its code fails to load, or the user goes elsewhere), so a mic no one takes is turned off. */
const UNCLAIMED_MS = 5000;

function takeBack(mic: Mic): boolean {
  clearTimeout(handedOn.get(mic));
  return handedOn.delete(mic);
}

/**
 * The mic as one surface uses it: what a surface turned on, it turns off when it closes, so the
 * browser's recording indicator never outlives the screen that asked. A mic that was already on is
 * left on, unless the last surface handed it over.
 */
export class MicLease {
  private readonly mic: Mic;
  private started = false;
  private kept = false;

  constructor(mic: Mic) {
    this.mic = mic;
  }

  start(deviceId?: string) {
    const s = this.mic.getState().status;
    if (s !== 'live' && s !== 'starting') this.started = true;
    return this.mic.start(deviceId);
  }

  /** Leaves the mic running for the next screen, which takes it over (setup hands straight on to Practice). False takes that back. */
  keep(on = true) {
    this.kept = on;
    // Taken back after this surface closed: no one is coming for the mic.
    if (!on && takeBack(this.mic)) void this.mic.stop();
  }

  /** Takes over a mic the last screen left running, so this one turns it off. */
  adopt() {
    if (takeBack(this.mic)) this.started = true;
  }

  release() {
    if (!this.started) return;
    this.started = false;
    // One that isn't live has nothing to hand on, and stopping it lets the next screen ask again.
    if (!this.kept || this.mic.getState().status !== 'live') return void this.mic.stop();
    const unclaimed = () => takeBack(this.mic) && void this.mic.stop();
    handedOn.set(this.mic, setTimeout(unclaimed, UNCLAIMED_MS));
  }
}
