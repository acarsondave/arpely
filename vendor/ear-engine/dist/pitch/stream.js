import { YinPitchTracker } from './yin.js';
import { NoteSegmenter } from './segmenter.js';
import { EnergyOnsetDetector } from './onset.js';
/** YIN + note segmentation + onset detection behind one push() call. */
export class MonophonicStream {
    tracker;
    seg;
    onset;
    constructor(opts) {
        this.tracker = new YinPitchTracker(opts);
        this.seg = new NoteSegmenter(opts.segmenter);
        this.onset = opts.onsets === false ? null : new EnergyOnsetDetector({ sampleRate: opts.sampleRate });
    }
    /** Returns frames (copies) and events completed by this chunk. */
    push(chunk) {
        const events = [];
        const frames = this.tracker.pushCollect(chunk);
        for (const f of frames)
            events.push(...this.seg.push(f));
        if (this.onset)
            events.push(...this.onset.push(chunk));
        return { frames, events };
    }
    flush() {
        return this.seg.flush();
    }
}
