export class FakeTrack extends EventTarget {
  stopped = false;
  muted = false;
  readyState: MediaStreamTrackState = 'live';
  /** The device itself is gone, so asking for it again fails. */
  gone = false;
  /** Safari renames a running track when the sound moves to another microphone. */
  label: string;
  constructor(label: string) {
    super();
    this.label = label;
  }
  getSettings() {
    return { deviceId: this.label };
  }
  stop() {
    this.stopped = true;
  }
  /** What the browser does when the device is unplugged or permission is revoked mid-session. */
  unplug() {
    this.gone = true;
    this.end();
  }
  /** iOS ending the track for an interruption (Siri): the device is still there. */
  end() {
    this.readyState = 'ended';
    this.dispatchEvent(new Event('ended'));
  }
  mute() {
    this.muted = true;
    this.dispatchEvent(new Event('mute'));
  }
}

export function fakeStream(track: FakeTrack | null) {
  const tracks = track ? [track] : [];
  return { getAudioTracks: () => tracks, getTracks: () => tracks } as unknown as MediaStream;
}

export function mediaError(name: string) {
  return Object.assign(new Error(name), { name });
}
