import type { EngineEvent, PitchFrame } from '../events.js';
import { YinPitchTracker, type YinOptions } from './yin.js';
import { type SegmenterOptions } from './segmenter.js';
export interface MonophonicStreamOptions extends YinOptions {
    segmenter?: SegmenterOptions;
    /** Also emit unpitched onsets. Default true. */
    onsets?: boolean;
}
/** YIN + note segmentation + onset detection behind one push() call. */
export declare class MonophonicStream {
    readonly tracker: YinPitchTracker;
    private readonly seg;
    private readonly onset;
    constructor(opts: MonophonicStreamOptions);
    /** Returns frames (copies) and events completed by this chunk. */
    push(chunk: Float32Array): {
        frames: PitchFrame[];
        events: EngineEvent[];
    };
    flush(): EngineEvent[];
}
