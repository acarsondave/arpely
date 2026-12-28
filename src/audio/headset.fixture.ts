import { FakeTrack, fakeStream, mediaError, setup } from './input.fixture';

/** Microphones as a browser lists them; the label doubles as the id, except for Chrome's "default". */
export const mics = (...labels: string[]) => labels.map((label) => ({ deviceId: label.startsWith('Default') ? 'default' : label, label }));

/** A browser with these microphones, the first one its default. Returns every id it was asked for. */
export function browser(labels: string[], opts: Parameters<typeof setup>[0] = {}) {
  const present = [...labels];
  const tracks: FakeTrack[] = [];
  const asked: unknown[] = [];
  const getUserMedia = async (c: MediaStreamConstraints) => {
    const want = (c.audio as MediaTrackConstraints).deviceId as { exact?: string } | undefined;
    asked.push(want);
    // Like Chrome, which passes over an `ideal` id for its own choice.
    if (want?.exact && !present.includes(want.exact)) throw mediaError('OverconstrainedError');
    const id = want?.exact ?? present[0];
    if (!id) throw mediaError('NotFoundError');
    const track = new FakeTrack(id);
    tracks.push(track);
    return fakeStream(track);
  };
  return { present, tracks, asked, ...setup({ getUserMedia, microphones: async () => mics(...present), handheld: false, ...opts }) };
}
