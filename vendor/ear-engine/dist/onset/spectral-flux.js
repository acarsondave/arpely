/**
 * Offline onset detection: log-frequency SuperFlux-style spectral flux + adaptive threshold peak picking.
 * Reference ideas: Bock & Widmer, "Maximum filter vibrato suppression for onset detection" (DAFx 2013),
 * and the adaptive peak-picking of Dixon (2006). Re-implemented from the published descriptions; no code copied.
 *
 * Why it exists: Basic Pitch's own onset head misses quiet re-attacks and the old energy-rise detector
 * (pitch/onset.ts) is a placeholder. Flux on a log-spaced, log-compressed spectrum reacts to *any* new
 * spectral energy (also at pitches already sounding), and the max-filter suppresses vibrato/bend ripples.
 */
import { FFT } from '../pitch/fft.js';
const DEF = {
    hopSec: 0.005, windowSec: 0.046, fminHz: 70, fmaxHz: 6000, bandsPerOctave: 12, gamma: 100, lag: 1, maxFilterBands: 3,
    delta: 3, meanPreSec: 0.2, meanPostSec: 0.04, peakHalfSec: 0.05, minGapSec: 0.03, timeShiftSec: -0.01, minFlux: 0.2,
};
export function spectralFluxOdf(x, sr, o = {}) {
    const p = { ...DEF, ...o };
    const hop = Math.max(1, Math.round(p.hopSec * sr));
    let nfft = 64;
    while (nfft < p.windowSec * sr)
        nfft <<= 1;
    const fft = new FFT(nfft);
    const win = new Float64Array(nfft);
    for (let i = 0; i < nfft; i++)
        win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / nfft);
    // triangular log-spaced filterbank over FFT bins
    const fmax = Math.min(p.fmaxHz, sr / 2 * 0.95);
    const nBands = Math.floor(Math.log2(fmax / p.fminHz) * p.bandsPerOctave);
    const edges = [];
    for (let b = 0; b <= nBands + 1; b++)
        edges.push((p.fminHz * Math.pow(2, b / p.bandsPerOctave) * nfft) / sr);
    const bands = [];
    for (let b = 1; b <= nBands; b++) {
        const l = edges[b - 1], c = edges[b], r = edges[b + 1];
        const lo = Math.max(1, Math.floor(l)), hi = Math.min(nfft / 2, Math.ceil(r));
        const w = new Float64Array(hi - lo + 1);
        let sum = 0;
        for (let k = lo; k <= hi; k++) {
            const v = k <= c ? (k - l) / Math.max(1e-9, c - l) : (r - k) / Math.max(1e-9, r - c);
            w[k - lo] = Math.max(0, v);
            sum += w[k - lo];
        }
        if (sum > 0)
            for (let k = 0; k < w.length; k++)
                w[k] /= sum;
        bands.push({ lo, w });
    }
    const nFrames = Math.max(0, Math.floor((x.length - nfft / 2) / hop) + 1);
    const spec = [];
    const re = new Float64Array(nfft), im = new Float64Array(nfft);
    for (let f = 0; f < nFrames; f++) {
        const start = f * hop - nfft / 2; // frame centred on f*hop
        for (let i = 0; i < nfft; i++) {
            const s = start + i;
            re[i] = s >= 0 && s < x.length ? x[s] * win[i] : 0;
            im[i] = 0;
        }
        fft.transform(re, im);
        const row = new Float32Array(nBands);
        for (let b = 0; b < nBands; b++) {
            const { lo, w } = bands[b];
            let m = 0;
            for (let k = 0; k < w.length; k++)
                m += w[k] * Math.hypot(re[lo + k], im[lo + k]);
            row[b] = Math.log1p((p.gamma * m) / nfft * 2);
        }
        spec.push(row);
    }
    const odf = new Float32Array(nFrames);
    const half = Math.floor(p.maxFilterBands / 2);
    for (let f = p.lag; f < nFrames; f++) {
        const cur = spec[f], ref = spec[f - p.lag];
        let s = 0;
        for (let b = 0; b < nBands; b++) {
            let m = 0;
            for (let k = Math.max(0, b - half); k <= Math.min(nBands - 1, b + half); k++)
                if (ref[k] > m)
                    m = ref[k];
            const d = cur[b] - m;
            if (d > 0)
                s += d;
        }
        odf[f] = s;
    }
    return { odf, hopSec: hop / sr };
}
export function detectOnsetsFlux(x, sr, o = {}) {
    const p = { ...DEF, ...o };
    const { odf, hopSec } = spectralFluxOdf(x, sr, o);
    return { odf, hopSec, onsets: pickPeaks(odf, hopSec, p) };
}
export function pickPeaks(odf, hopSec, p) {
    const n = odf.length;
    const pos = [];
    for (let i = 0; i < n; i++)
        if (odf[i] > 0)
            pos.push(odf[i]);
    if (!pos.length)
        return [];
    pos.sort((a, b) => a - b);
    const scale = pos[Math.floor(pos.length / 2)]; // median of positive ODF values: robust level of "no onset" flux
    const pre = Math.max(1, Math.round(p.meanPreSec / hopSec)), post = Math.round(p.meanPostSec / hopSec), ph = Math.max(1, Math.round(p.peakHalfSec / hopSec));
    // prefix sums for the local mean
    const cs = new Float64Array(n + 1);
    for (let i = 0; i < n; i++)
        cs[i + 1] = cs[i] + odf[i];
    const cand = [];
    for (let i = 1; i < n - 1; i++) {
        const v = odf[i];
        if (v <= 0)
            continue;
        let isMax = true;
        for (let k = Math.max(0, i - ph); k <= Math.min(n - 1, i + ph); k++)
            if (odf[k] > v || (odf[k] === v && k < i)) {
                isMax = false;
                break;
            }
        if (!isMax)
            continue;
        const a = Math.max(0, i - pre), b = Math.min(n, i + post + 1);
        const mean = (cs[b] - cs[a]) / (b - a);
        if (v >= p.minFlux && v >= mean + p.delta * scale)
            cand.push({ time: Math.max(0, i * hopSec - p.timeShiftSec), strength: v / scale });
    }
    const out = [];
    for (const c of cand) {
        const last = out[out.length - 1];
        if (last && c.time - last.time < p.minGapSec) {
            if (c.strength > last.strength)
                out[out.length - 1] = c;
        }
        else
            out.push(c);
    }
    return out;
}
