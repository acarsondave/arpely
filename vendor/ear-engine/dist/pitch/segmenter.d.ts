import type { PitchFrame, PitchedNoteEvent } from '../events.js';
export interface SegmenterOptions {
    /** Consecutive consistent voiced frames needed to open a note. Default 3. */
    minFrames?: number;
    /** Consecutive non-matching frames that close a note. Default 3. */
    releaseFrames?: number;
    /** A voiced frame further than this from the note centre does not belong to it. Default 70 cents. */
    splitCents?: number;
    source?: string;
}
/**
 * Turns monophonic PitchFrames into PitchedNoteEvents. Onset/offset resolution is one analysis
 * hop (see YinPitchTracker.hop). The note's `midi` is the rounded median pitch; the cents
 * contour keeps the deviation, so a bend or vibrato is not flattened into one number.
 * Re-attacks of the same pitch with no gap are NOT split (needs an onset cue; known limitation).
 */
export declare class NoteSegmenter {
    private readonly minFrames;
    private readonly releaseFrames;
    private readonly splitCents;
    private readonly source;
    private cand;
    private open;
    private miss;
    private lastFrameDt;
    private lastTime;
    constructor(opts?: SegmenterOptions);
    /** Feed one frame (copied). Returns notes that finished on this frame. */
    push(frame: PitchFrame): PitchedNoteEvent[];
    /** The note currently sounding (offset: null), if any. */
    current(): PitchedNoteEvent | null;
    /** End of stream: close any open note. */
    flush(): PitchedNoteEvent[];
    private finish;
}
export declare function median(xs: number[]): number;
