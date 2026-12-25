import { CONTOUR_BINS_PER_SEMITONE, DEFAULT_DECODE_PARAMS, FFT_HOP, FRAMES_PER_WINDOW, MIDI_OFFSET, N_CONTOUR_BINS, N_NOTE_BINS, OVERLAP_FRAMES, SAMPLE_RATE, WINDOW_SAMPLES, decodeNotes, modelFramesToTime, } from './decode.js';
import { resample } from '../audio/resample.js';
import { refineNotes, refinedContour } from './refine.js';
import { EVENT_SCHEMA, } from '../events.js';
/** Pinned model identity. `loadNodeRuntime` refuses other bytes unless told to allow them. */
export const BASIC_PITCH_MODEL = {
    name: 'basic-pitch icassp_2022 nmp.onnx',
    sha256: '2c3c1d144bfa61ad236e92e169c13535c880469a12a047d4e73451f2c059a0ec',
    licence: 'Apache-2.0 (code + model file as published in spotify/basic-pitch; training-data terms not separately cleared)',
    sourceCommit: 'fa5997af0a8210982619003269994a1be25eddf3',
};
export const GUITAR_PROFILE = {
    decode: { onsetThreshold: 0.6, frameThreshold: 0.3, minNoteLen: 7, energyTol: 3, melodiaTrick: false },
    refine: { harmonics: { intervals: [12, 24], ratio: 0.8, onsetTolFrames: 6, minOverlap: 0.3 } },
    contour: { biasCents: -27.4, interpolate: true },
};
/** Run the network over the whole signal with upstream's overlapping-window schedule and unwrap. */
export async function runBasicPitch(audio22k, runtime) {
    const overlapLen = OVERLAP_FRAMES * FFT_HOP;
    const hop = WINDOW_SAMPLES - overlapLen;
    const padded = new Float32Array(overlapLen / 2 + audio22k.length);
    padded.set(audio22k, overlapLen / 2);
    const keep = FRAMES_PER_WINDOW - OVERLAP_FRAMES;
    const nWin = Math.ceil(padded.length / hop);
    const note = new Float32Array(nWin * keep * N_NOTE_BINS);
    const onset = new Float32Array(nWin * keep * N_NOTE_BINS);
    const contour = new Float32Array(nWin * keep * N_CONTOUR_BINS);
    const half = OVERLAP_FRAMES / 2;
    for (let w = 0; w < nWin; w++) {
        const win = new Float32Array(WINDOW_SAMPLES); // zero padded tail
        win.set(padded.subarray(w * hop, w * hop + WINDOW_SAMPLES));
        const r = await runtime.run(win);
        note.set(r.note.subarray(half * N_NOTE_BINS, (half + keep) * N_NOTE_BINS), w * keep * N_NOTE_BINS);
        onset.set(r.onset.subarray(half * N_NOTE_BINS, (half + keep) * N_NOTE_BINS), w * keep * N_NOTE_BINS);
        contour.set(r.contour.subarray(half * N_CONTOUR_BINS, (half + keep) * N_CONTOUR_BINS), w * keep * N_CONTOUR_BINS);
    }
    // trim exactly as upstream unwrap_output (pinned commit): int(len / hop * frames_per_window)
    const nFrames = Math.min(nWin * keep, Math.floor((audio22k.length / hop) * keep));
    return {
        nFrames,
        note: note.subarray(0, nFrames * N_NOTE_BINS),
        onset: onset.subarray(0, nFrames * N_NOTE_BINS),
        contour: contour.subarray(0, nFrames * N_CONTOUR_BINS),
    };
}
export function notesToEvents(raw, nFrames, opts = {}, out) {
    const t = modelFramesToTime(nFrames);
    const offsetBins = opts.contourOffsetBins ?? 0;
    const minConf = opts.minConfidence ?? 0;
    const events = [];
    for (const n of raw) {
        if (n.amplitude < minConf)
            continue;
        const onset = t[n.startFrame];
        const offset = t[Math.min(n.endFrame, nFrames - 1)];
        const len = n.endFrame - n.startFrame;
        const fine = opts.contour && out ? refinedContour(out, n, opts.contour) : null;
        events.push({
            kind: 'note',
            onset,
            offset,
            midi: n.midi,
            contour: {
                startTime: onset,
                hopSec: len > 1 ? (offset - onset) / len : FFT_HOP / SAMPLE_RATE,
                cents: fine ? Array.from(fine) : Array.from(n.bends, (b) => ((b + offsetBins) * 100) / CONTOUR_BINS_PER_SEMITONE),
                quantisationCents: fine ? null : 100 / CONTOUR_BINS_PER_SEMITONE,
            },
            confidence: n.amplitude,
            confidenceKind: 'model-activation',
            source: 'basic-pitch-onnx',
        });
    }
    return events;
}
/** Fold the note-activation posteriorgram into 12 pitch classes at a coarse step. No chord labels. */
export function chromaFrames(out, stepSec) {
    const t = modelFramesToTime(out.nFrames);
    const frames = [];
    const step = Math.max(1, Math.round(stepSec / (FFT_HOP / SAMPLE_RATE)));
    for (let i = 0; i < out.nFrames; i += step) {
        const chroma = new Array(12).fill(0);
        for (let f = 0; f < N_NOTE_BINS; f++)
            chroma[(f + MIDI_OFFSET) % 12] += out.note[i * N_NOTE_BINS + f];
        const peak = Math.max(...chroma);
        const quiet = peak < 0.3;
        frames.push({
            kind: 'pitch-class',
            time: t[i],
            chroma: quiet ? chroma.map(() => 0) : chroma.map((c) => c / peak),
            label: null,
            confidence: Math.min(1, peak),
            confidenceKind: 'chroma-peak',
            abstain: quiet ? 'silence' : null,
            source: 'basic-pitch-onnx-fold',
        });
    }
    return frames;
}
export function silenceEvents(x, sr, minSec, rmsThreshold) {
    const blk = Math.max(1, Math.round(sr * 0.1));
    const events = [];
    let runStart = -1;
    const nBlocks = Math.ceil(x.length / blk);
    for (let b = 0; b <= nBlocks; b++) {
        let quiet = false;
        if (b < nBlocks) {
            let s = 0;
            const end = Math.min(x.length, (b + 1) * blk);
            for (let i = b * blk; i < end; i++)
                s += x[i] * x[i];
            quiet = Math.sqrt(s / (end - b * blk)) < rmsThreshold;
        }
        if (quiet && runStart < 0)
            runStart = b;
        if (!quiet && runStart >= 0) {
            const start = (runStart * blk) / sr;
            const end = Math.min(x.length, b * blk) / sr;
            if (end - start >= minSec)
                events.push({ kind: 'abstain', start, end, reason: 'silence', source: 'level-gate@0' });
            runStart = -1;
        }
    }
    return events;
}
/**
 * Polyphonic transcription of a whole mono signal (any sample rate; resampled to 22.05 kHz).
 * Offline: the network needs full 2 s windows, so this is "near-real-time by chunks", not a
 * causal streaming transcriber.
 */
export async function transcribe(mono, sampleRate, runtime, opts = {}) {
    const notesLog = [];
    const duration = mono.length / sampleRate;
    const model = opts.model ?? BASIC_PITCH_MODEL;
    const prof = opts.profile === 'guitar' ? GUITAR_PROFILE : null;
    const params = { ...DEFAULT_DECODE_PARAMS, ...prof?.decode };
    const refine = { ...prof?.refine, ...opts.refine };
    const contour = opts.contour ?? prof?.contour;
    for (const k of ['onsetThreshold', 'frameThreshold', 'minNoteLen', 'inferOnsets', 'melodiaTrick', 'energyTol', 'minFreqHz', 'maxFreqHz'])
        if (opts[k] !== undefined)
            params[k] = opts[k];
    const result = (events) => ({
        schema: EVENT_SCHEMA,
        durationSec: duration,
        inputSampleRate: sampleRate,
        analysisSampleRate: SAMPLE_RATE,
        events,
        provenance: {
            engine: 'ear-engine',
            model,
            runtime: runtime.description,
            params: {
                ...params, profile: opts.profile ?? 'upstream', contourOffsetBins: opts.contourOffsetBins ?? 0, minConfidence: opts.minConfidence ?? 0,
                ...(contour ? { contourBiasCents: contour.biasCents, contourInterpolate: contour.interpolate } : {}),
                ...(refine.harmonics ? { harmonicRatio: refine.harmonics.ratio } : {}),
            },
            notes: notesLog,
        },
    });
    if (duration < 0.25) {
        notesLog.push('input shorter than 0.25 s: no analysis attempted');
        return result([{ kind: 'abstain', start: 0, end: duration, reason: 'too-short', source: 'input-gate@0' }]);
    }
    const x = sampleRate === SAMPLE_RATE ? mono : resample(mono, sampleRate, SAMPLE_RATE);
    if (sampleRate !== SAMPLE_RATE)
        notesLog.push(`resampled ${sampleRate} -> ${SAMPLE_RATE} Hz with ear-engine windowed-sinc (not librosa/soxr)`);
    const out = await runBasicPitch(x, runtime);
    const raw = refineNotes(decodeNotes(out, params), out, null, refine);
    const events = notesToEvents(raw, out.nFrames, { ...opts, contour }, out);
    if ((opts.silenceMinSec ?? 0.5) > 0)
        events.push(...silenceEvents(x, SAMPLE_RATE, opts.silenceMinSec ?? 0.5, opts.silenceRms ?? 1e-4));
    if ((opts.chromaStepSec ?? 0) > 0)
        events.push(...chromaFrames(out, opts.chromaStepSec));
    const start = (e) => (e.kind === 'abstain' ? e.start : e.kind === 'note' ? e.onset : e.time);
    events.sort((a, b) => start(a) - start(b));
    return result(events);
}
