// Audio-thread half of the input: forwards the microphone signal to the main thread in blocks.
// No analysis here; the level and ear-engine's tracker run on the main thread (see input.ts).

declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, ctor: new () => AudioWorkletProcessor): void;
declare const currentFrame: number;
declare const sampleRate: number;

/** Samples per message: 4 render quanta, ~11 ms at 44.1 kHz, the tracker's hop size. */
const BLOCK = 512;

class Capture extends AudioWorkletProcessor {
  private block = new Float32Array(BLOCK);
  private filled = 0;
  /** Context time of the block's first sample: the clock the click is scheduled on. */
  private at = 0;

  process(inputs: Float32Array[][]): boolean {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    let offset = 0;
    while (offset < channel.length) {
      if (this.filled === 0) this.at = (currentFrame + offset) / sampleRate;
      const n = Math.min(BLOCK - this.filled, channel.length - offset);
      this.block.set(channel.subarray(offset, offset + n), this.filled);
      this.filled += n;
      offset += n;
      if (this.filled === BLOCK) {
        this.port.postMessage({ block: this.block, at: this.at }, [this.block.buffer]);
        this.block = new Float32Array(BLOCK);
        this.filled = 0;
      }
    }
    return true;
  }
}

registerProcessor('arpely-capture', Capture);
