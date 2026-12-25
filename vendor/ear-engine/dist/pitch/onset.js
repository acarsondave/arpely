/**
 * Crude broadband energy-rise onset detector. Emits `UnpitchedOnsetEvent`s: it makes no claim
 * about pitch and cannot tell a re-attack from a swell inside a ringing note. `detectOnsetsFlux`
 * is the measured alternative for recordings, `StrumDetector` for live strums.
 */
export class EnergyOnsetDetector {
    block;
    ratio;
    floor;
    refractory;
    sr;
    acc = 0;
    n = 0;
    blocks = 0;
    hist = [];
    lastOnset = -Infinity;
    constructor(opts) {
        this.sr = opts.sampleRate;
        this.block = opts.block ?? 256;
        this.ratio = opts.ratio ?? 3;
        this.floor = opts.floorRms ?? 0.01;
        this.refractory = opts.refractorySec ?? 0.08;
    }
    push(samples) {
        const out = [];
        for (let i = 0; i < samples.length; i++) {
            this.acc += samples[i] * samples[i];
            if (++this.n === this.block) {
                const rms = Math.sqrt(this.acc / this.block);
                this.acc = 0;
                this.n = 0;
                const t = (this.blocks * this.block) / this.sr;
                this.blocks++;
                const recent = this.hist.length ? Math.max(...this.hist) : 0;
                if (rms >= this.floor && t - this.lastOnset >= this.refractory && this.hist.length >= 2) {
                    const strength = rms / Math.max(recent, 1e-6);
                    if (strength >= this.ratio) {
                        this.lastOnset = t;
                        out.push({
                            kind: 'onset',
                            time: t,
                            strength,
                            confidence: Math.min(1, (strength - 1) / (this.ratio * 3)),
                            confidenceKind: 'onset-strength',
                            source: 'energy-onset@0',
                        });
                    }
                }
                this.hist.push(rms);
                if (this.hist.length > 6)
                    this.hist.shift();
            }
        }
        return out;
    }
}
