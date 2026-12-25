/**
 * How far the level jumps at a strike: its loudest just after the onset over the loudest just before. A chord still ringing can swell
 * enough to trip the onset detector; that comes out near 1, and a strum well over it.
 *
 * It listens to the input as it came, ahead of `LowCut`, whose changing cut would read as a change in level.
 */
/** Where the middle starts: a thump on the body is mostly under it, and nearly every strum has plenty over it. */
export declare const MID_HZ = 250;
export declare class LevelRise {
    private readonly size;
    private readonly step;
    private readonly smooth;
    private readonly gain;
    private readonly a1;
    private readonly a2;
    private x1;
    private x2;
    private y1;
    private y2;
    private once;
    private twice;
    /** RMS per step, newest last; `end` is the time the newest ends at. */
    private readonly levels;
    private end;
    private sum;
    private summed;
    private started;
    constructor(sampleRate: number, lowHz?: number);
    sample(x: number): void;
    /** The loudest level wholly or partly inside [from, to); 0 when none is kept. */
    private loudest;
    /** The rise at `onset` (seconds from the first sample), or undefined with nothing before it to measure against. */
    at(onset: number): number | undefined;
}
