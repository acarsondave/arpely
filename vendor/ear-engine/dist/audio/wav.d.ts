export interface DecodedAudio {
    sampleRate: number;
    /** One Float32Array per channel, samples in [-1, 1]. */
    channels: Float32Array[];
}
/** Minimal RIFF/WAVE reader: PCM 8/16/24/32-bit, IEEE float 32/64, WAVE_FORMAT_EXTENSIBLE. Throws on anything else. */
export declare function decodeWav(bytes: Uint8Array): DecodedAudio;
/** Average all channels. */
export declare function toMono(channels: Float32Array[]): Float32Array;
/** Encode mono float samples as 16-bit PCM WAV (for tests/fixtures/debug). */
export declare function encodeWav16(samples: Float32Array, sampleRate: number): Uint8Array;
