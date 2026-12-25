/**
 * How far the level jumps at a strike: its loudest just after the onset over the loudest just before. A chord still ringing can swell
 * enough to trip the onset detector; that comes out near 1, and a strum well over it.
 *
 * It listens to the input as it came, ahead of `LowCut`, whose changing cut would read as a change in level.
 */
/** One level per this long: longer than a low E's cycle, so its own wave doesn't read as a rise. */
const LEVEL_SEC = 0.023;
/** Levels kept, about 1.5 s: past the last window a strum is judged on. */
const LEVELS = 64;
/** The band measured, unless told to start higher. Under the low E there is only hum and a microphone's DC offset, which hid soft strums; from 6 kHz up there are metronome clicks, often louder than the strum they lead. */
const LOW_HZ = 70, HIGH_HZ = 1500;
/** Where the middle starts: a thump on the body is mostly under it, and nearly every strum has plenty over it. */
export const MID_HZ = 250;
/** The strike is read until `AFTER_SEC` after the onset, about when the first evidence is due (which can miss the newest unfinished step), and compared with the `BEFORE_SEC` up to `EDGE_SEC` before it: an onset can sit a little late on its own attack. */
const AFTER_SEC = 0.12, BEFORE_SEC = 0.19, EDGE_SEC = 0.04;
export class LevelRise {
    size;
    step;
    smooth;
    // The high-pass: second-order Butterworth, direct form I.
    gain;
    a1;
    a2;
    x1 = 0;
    x2 = 0;
    y1 = 0;
    y2 = 0;
    // The low-pass: two one-pole filters in a row.
    once = 0;
    twice = 0;
    /** RMS per step, newest last; `end` is the time the newest ends at. */
    levels = [];
    end = 0;
    sum = 0;
    summed = 0;
    started = false;
    constructor(sampleRate, lowHz = LOW_HZ) {
        this.size = Math.max(1, Math.round(LEVEL_SEC * sampleRate));
        this.step = this.size / sampleRate;
        this.smooth = 1 - Math.exp((-2 * Math.PI * HIGH_HZ) / sampleRate);
        const w = Math.tan((Math.PI * lowHz) / sampleRate);
        this.gain = 1 / (1 + Math.SQRT2 * w + w * w);
        this.a1 = 2 * this.gain * (w * w - 1);
        this.a2 = this.gain * (1 - Math.SQRT2 * w + w * w);
    }
    sample(x) {
        // Start settled on the input's offset, or a DC offset reads as a jump at the first sample.
        if (!this.started) {
            this.started = true;
            this.x1 = this.x2 = x;
        }
        const y = this.gain * (x - 2 * this.x1 + this.x2) - this.a1 * this.y1 - this.a2 * this.y2;
        this.x2 = this.x1;
        this.x1 = x;
        this.y2 = this.y1;
        this.y1 = y;
        this.once += this.smooth * (y - this.once);
        this.twice += this.smooth * (this.once - this.twice);
        this.sum += this.twice * this.twice;
        if (++this.summed < this.size)
            return;
        this.levels.push(Math.sqrt(this.sum / this.size));
        if (this.levels.length > LEVELS)
            this.levels.shift();
        this.end += this.step;
        this.sum = this.summed = 0;
    }
    /** The loudest level wholly or partly inside [from, to); 0 when none is kept. */
    loudest(from, to) {
        const start = this.end - this.levels.length * this.step;
        return this.levels.reduce((max, l, i) => (start + (i + 1) * this.step > from && start + i * this.step < to ? Math.max(max, l) : max), 0);
    }
    /** The rise at `onset` (seconds from the first sample), or undefined with nothing before it to measure against. */
    at(onset) {
        const before = this.loudest(onset - BEFORE_SEC, onset - EDGE_SEC);
        return before > 0 ? this.loudest(onset - EDGE_SEC, onset + AFTER_SEC) / before : undefined;
    }
}
