export type MicInfo = { sampleRate: number; device: string; insteadOf?: string; settings: Record<string, unknown> };

export function describeMic(track: MediaStreamTrack, sampleRate: number, insteadOf: string | undefined): MicInfo {
  const s: MediaTrackSettings & { latency?: number } = track.getSettings?.() ?? {};
  const { echoCancellation, noiseSuppression, autoGainControl, channelCount, latency } = s;
  return { sampleRate, device: track.label || 'Microphone', insteadOf, settings: { echoCancellation, noiseSuppression, autoGainControl, sampleRate: s.sampleRate, channelCount, latency } };
}
