export declare class LowCut {
    private cut;
    private b0;
    private b1;
    private b2;
    private a1;
    private a2;
    private x1;
    private x2;
    private y1;
    private y2;
    private readonly fs;
    constructor(fs: number, start?: number);
    /** The cut in use, dB. */
    get db(): number;
    sample(x: number): number;
    /** Follow one sounding frame, already cut: the levels of its bins, `binHz` apart, from bin `from` up. `sec` is the time since the last frame. */
    follow(mag: ArrayLike<number>, from: number, binHz: number, sec: number): void;
    private set;
}
